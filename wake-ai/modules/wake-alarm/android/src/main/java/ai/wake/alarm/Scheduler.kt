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
      val at = AlarmTime.owed(before[a.id], a.hour, a.minute, a.days, a.onceDate, now) ?: AlarmTime.next(a.hour, a.minute, a.days, a.onceDate, now) ?: continue
      set(c, a.id, at, at)
      next[a.id] = at
    }
    store.snoozed?.let { (ring, until) ->
      val at = maxOf(until, now + 1000)
      set(c, SNOOZE_KEY, at, ring.scheduledAt)
      next[SNOOZE_KEY] = at
    }
    store.scheduled = next
    Log.i(TAG, "scheduled $next")
    return next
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
