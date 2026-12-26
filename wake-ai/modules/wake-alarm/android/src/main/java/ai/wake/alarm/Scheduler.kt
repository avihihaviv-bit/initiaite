package ai.wake.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log

const val TAG = "WakeAlarm"

object Scheduler {
  private const val SNOOZE_KEY = "snooze"
  const val PRE = "pre-"
  const val BED = "bed"

  fun canScheduleExact(c: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager(c).canScheduleExactAlarms()

  private fun manager(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  /** Rebuilds every registration from the store. Safe to call at any time, from any process state. */
  @Synchronized
  fun sync(c: Context, now: Long = System.currentTimeMillis()): Map<String, Long> {
    val store = AlarmStore(c)
    val before = store.scheduled
    before.keys.forEach { cancel(c, it) }
    val next = LinkedHashMap<String, Long>()
    for (a in store.alarms.filter { it.enabled }) {
      val at = a.owed(before[a.id], now) ?: a.next(now) ?: continue
      set(c, a.id, at, at)
      next[a.id] = at
      // After the main alarm is safely registered, and unable to affect it.
      try { registerPre(c, a, at, now)?.let { next[PRE + a.id] = it } } catch (e: Exception) { Log.e(TAG, "gentle sound not scheduled", e) }
    }
    try { registerBedtime(c, now)?.let { next[BED] = it } } catch (e: Exception) { Log.e(TAG, "bedtime reminder not scheduled", e) }
    store.snoozed?.let { (ring, until) ->
      val at = maxOf(until, now + 1000)
      set(c, SNOOZE_KEY, at, ring.scheduledAt)
      next[SNOOZE_KEY] = at
    }
    store.scheduled = next
    Log.i(TAG, "scheduled $next")
    return next
  }

  private fun registerBedtime(c: Context, now: Long): Long? {
    val b = AlarmStore(c).bedtime ?: return null
    val days = b.getJSONArray("days").let { d -> (0 until d.length()).map { d.getInt(it) } }.ifEmpty { return null }
    val at = AlarmTime.next(b.getInt("hour"), b.getInt("minute"), days, null, now) ?: return null
    val fire = PendingIntent.getBroadcast(c, 0, intent(c, BED), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    manager(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire) // a reminder may be a few minutes late
    return at
  }

  private fun registerPre(c: Context, a: StoredAlarm, main: Long, now: Long): Long? {
    val pre = a.pre ?: return null
    var due = main
    var at = AlarmTime.preTimes(pre, due).firstOrNull { it > now }
    if (at == null) { // already inside the window: the next occurrence has its own
      due = a.next(main) ?: return null
      at = AlarmTime.preTimes(pre, due).first()
    }
    val fire = PendingIntent.getBroadcast(c, 0, intent(c, PRE + a.id).putExtra("scheduledAt", at).putExtra("mainAt", due), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    // Not setAlarmClock: the lock screen must keep showing the time of the main alarm.
    if (canScheduleExact(c)) manager(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire) else manager(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire)
    return at
  }

  /** setAlarmClock is exact, exempt from Doze, and shows the system's alarm icon. */
  private fun set(c: Context, key: String, at: Long, scheduledAt: Long) {
    val fire = PendingIntent.getBroadcast(c, 0, intent(c, key).putExtra("scheduledAt", scheduledAt), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    if (canScheduleExact(c)) {
      try {
        manager(c).setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(c)), fire)
        return
      } catch (e: SecurityException) {
        Log.w(TAG, "exact alarms refused", e)
      }
    }
    // Permission is missing. An inexact alarm is late, but better than silence; the reliability screen explains.
    manager(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire)
  }

  private fun cancel(c: Context, key: String) {
    PendingIntent.getBroadcast(c, 0, intent(c, key), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)?.let {
      manager(c).cancel(it)
      it.cancel()
    }
  }

  private fun intent(c: Context, key: String) = Intent(c, AlarmReceiver::class.java).setData(Uri.parse("wakealarm://$key"))
    .addFlags(Intent.FLAG_RECEIVER_FOREGROUND) // do not wait behind other apps' background broadcasts

  fun openApp(c: Context): PendingIntent {
    val i = (c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent())
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Called when AlarmManager fires. Returns the ring to start, or null if it should be ignored. */
  @Synchronized
  fun fire(c: Context, key: String, scheduledAt: Long): Ring? {
    val store = AlarmStore(c)
    val now = System.currentTimeMillis()
    store.scheduled = store.scheduled - key // delivered, so sync() must not treat it as still owed
    val ring = if (key == SNOOZE_KEY) {
      val s = store.snoozed?.first
      store.snoozed = null
      s?.copy(rangAt = now)
    } else {
      store.alarms.find { it.id == key }?.let { Ring(it.id, it.label, scheduledAt, now, 0, it.snoozeMax, it.hasChallenge) }
    }
    if (ring != null && store.ringing?.let { it.alarmId == ring.alarmId && it.scheduledAt == ring.scheduledAt && it.snoozes == ring.snoozes } == true && RingService.running) {
      sync(c, now) // delivered twice: keep the next one registered, do not start again
      return null
    }
    if (ring != null) {
      // A different alarm replaces one still ringing or snoozed, which is then recorded as missed.
      listOfNotNull(store.ringing, store.snoozed?.first).filter { it.scheduledAt != ring.scheduledAt || it.alarmId != ring.alarmId }.forEach { store.log("missed", it) }
      if (key != SNOOZE_KEY) store.snoozed = null
      store.ringing = ring
      store.log("rang", ring)
    }
    sync(c, now)
    return ring
  }
}
