package ai.wake.focus

import android.app.AlarmManager
import android.app.AppOpsManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.util.Log
import androidx.core.content.ContextCompat

const val TAG = "WakeFocus"

object Focus {
  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences("wake_focus", Context.MODE_PRIVATE)
  fun rules(c: Context): List<Rule> = runCatching { Rule.list(prefs(c).getString("rules", "[]") ?: "[]") }.getOrDefault(emptyList())
  fun save(c: Context, json: String) { Rule.list(json); prefs(c).edit().putString("rules", json).commit() }

  fun hasUsage(c: Context): Boolean {
    val ops = c.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    @Suppress("DEPRECATION")
    return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName) == AppOpsManager.MODE_ALLOWED
  }
  fun hasOverlay(c: Context) = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c)
  fun ready(c: Context) = hasUsage(c) && hasOverlay(c)

  /** Calls, messages, settings, the home screen and this app stay reachable, whatever was chosen. */
  fun protectedApps(c: Context): Set<String> {
    val out = hashSetOf(c.packageName, "android", "com.android.systemui", "com.android.settings", "com.android.phone", "com.android.server.telecom", "com.android.emergency", "com.google.android.apps.safetyhub", "com.android.incallui", "com.samsung.android.incallui")
    runCatching { (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage?.let(out::add) }
    runCatching { Telephony.Sms.getDefaultSmsPackage(c)?.let(out::add) }
    c.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0).forEach { out.add(it.activityInfo.packageName) }
    return out
  }
  fun blocked(c: Context, now: Long = System.currentTimeMillis()): Map<String, Long> = FocusTime.blocked(rules(c), now).let { all -> val keep = if (all.isEmpty()) emptySet() else protectedApps(c); all.filterKeys { it !in keep } }

  /** Starts or stops the watcher and books the next start. Safe to call at any time. */
  fun sync(c: Context) {
    val now = System.currentTimeMillis()
    if (ready(c) && blocked(c, now).isNotEmpty()) runCatching { ContextCompat.startForegroundService(c, Intent(c, FocusService::class.java)) }.onFailure { Log.e(TAG, "could not start", it) }
    else c.stopService(Intent(c, FocusService::class.java))
    val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val fire = PendingIntent.getBroadcast(c, 0, Intent(c, FocusReceiver::class.java).setData(Uri.parse("wakefocus://next")), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    am.cancel(fire)
    val next = FocusTime.nextStart(rules(c), now) ?: return
    if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, fire) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, fire)
    Log.i(TAG, "next block starts at $next")
  }
}

class FocusReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = Focus.sync(context)
}
