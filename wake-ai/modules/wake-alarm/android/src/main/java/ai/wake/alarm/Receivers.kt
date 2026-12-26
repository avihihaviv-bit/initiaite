package ai.wake.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val key = intent.data?.host ?: return
    if (key == Scheduler.BED) {
      runCatching { Bedtime.show(context) }.onFailure { Log.e(TAG, "bedtime reminder failed", it) }
      Scheduler.sync(context)
      return
    }
    if (key.startsWith(Scheduler.PRE)) {
      val main = intent.getLongExtra("mainAt", 0)
      Log.i(TAG, "gentle $key ${System.currentTimeMillis() - intent.getLongExtra("scheduledAt", 0)}ms after due")
      runCatching { PreService.start(context, key.removePrefix(Scheduler.PRE), intent.getLongExtra("scheduledAt", 0), main) }.onFailure { Log.e(TAG, "gentle sound failed", it) }
      Scheduler.sync(context)
      return
    }
    val ring = Scheduler.fire(context, key, intent.getLongExtra("scheduledAt", System.currentTimeMillis())) ?: return
    Log.i(TAG, "fired $key ${System.currentTimeMillis() - ring.scheduledAt}ms after due")
    RingService.start(context)
  }
}

/** Android drops every alarm on reboot, and wall-clock times shift with the clock or zone. */
class RestoreReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Log.i(TAG, "restore: ${intent.action}")
    val store = AlarmStore(context)
    val restarted = intent.action == Intent.ACTION_LOCKED_BOOT_COMPLETED || intent.action == Intent.ACTION_BOOT_COMPLETED
    store.ringing?.let { ring ->
      // The phone restarted while ringing: resume shortly if it was recent, otherwise record it.
      if (restarted && !RingService.running) {
        store.ringing = null
        if (System.currentTimeMillis() - ring.rangAt < RingService.MAX_RING_MS) store.snoozed = ring to System.currentTimeMillis() + 5_000
        else store.log("missed", ring)
      }
    }
    Scheduler.sync(context)
  }
}
