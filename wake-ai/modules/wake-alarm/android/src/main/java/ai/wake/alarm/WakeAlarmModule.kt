package ai.wake.alarm

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import java.lang.ref.WeakReference

class WakeAlarmModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("WakeAlarm")
    Events("onChange")

    OnCreate { current = WeakReference(this@WakeAlarmModule) }

    /** Replaces the full set of alarms, enabled or not. Returns alarm id to next trigger time as JSON. */
    AsyncFunction("setAlarms") { json: String ->
      val a = JSONArray(json)
      val store = AlarmStore(context)
      store.alarms = (0 until a.length()).map { StoredAlarm.from(a.getJSONObject(it)) }
      store.snoozed?.let { (ring, _) -> if (store.alarms.none { it.id == ring.alarmId }) store.snoozed = null }
      PreService.current?.let { p -> if (store.alarms.none { it.id == p.alarmId && it.enabled && it.pre != null }) PreService.stop(context) }
      org.json.JSONObject(Scheduler.sync(context)).toString()
    }
    Function("getRinging") { AlarmStore(context).ringing?.json()?.toString() }
    Function("getSnoozed") { AlarmStore(context).snoozed?.let { (ring, until) -> ring.json().put("until", until).toString() } }
    AsyncFunction("finishRinging") { RingService.finish(context).also { LockScreen.update() } }
    AsyncFunction("snooze") { RingService.snooze(context).also { LockScreen.update() } }
    AsyncFunction("cancelSnooze") {
      val store = AlarmStore(context)
      store.snoozed?.first?.let { store.log("skipped", it) }
      store.snoozed = null
      Scheduler.sync(context)
      Unit
    }
    AsyncFunction("setLevel") { level: Double -> RingService.level(context, level.toFloat()) }
    AsyncFunction("getEvents") { AlarmStore(context).events() }
    AsyncFunction("acknowledgeEvents") { ids: List<String> -> AlarmStore(context).acknowledge(ids.toSet()) }

    AsyncFunction("setBedtime") { json: String? ->
      AlarmStore(context).bedtime = json?.let { org.json.JSONObject(it) }
      Scheduler.sync(context)
      Unit
    }
    Function("getPre") { PreService.current?.let { org.json.JSONObject().put("alarmId", it.alarmId).put("mainAt", it.mainAt).toString() } }
    AsyncFunction("stopPre") { PreService.stop(context) }
    AsyncFunction("preview") { sound: String -> Preview.play(context, sound) }
    AsyncFunction("previewLevel") { level: Double -> Preview.level(level.toFloat()) }
    AsyncFunction("stopPreview") { Preview.stop() }

    AsyncFunction("getReliability") {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      RingService.channel(context)
      val channelOk = Build.VERSION.SDK_INT < 26 || nm.getNotificationChannel(RingService.CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
      mapOf(
        "notifications" to (NotificationManagerCompat.from(context).areNotificationsEnabled() && channelOk),
        "exactAlarms" to Scheduler.canScheduleExact(context),
        "fullScreen" to (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()),
        "batteryUnrestricted" to (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName),
        "alarmVolume" to audio.getStreamVolume(AudioManager.STREAM_ALARM).toDouble() / audio.getStreamMaxVolume(AudioManager.STREAM_ALARM),
        "manufacturer" to Build.MANUFACTURER.lowercase(),
        "scheduled" to AlarmStore(context).scheduled.keys.count { !it.startsWith(Scheduler.PRE) && it != Scheduler.BED }
      )
    }
    AsyncFunction("requestPermission") { promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) promise.resolve(null)
      else Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.POST_NOTIFICATIONS)
    }
    AsyncFunction("openSettings") { which: String ->
      val pkg = Uri.parse("package:${context.packageName}")
      val intent = when {
        which == "exactAlarms" && Build.VERSION.SDK_INT >= 31 -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg)
        which == "fullScreen" && Build.VERSION.SDK_INT >= 34 -> Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg)
        which == "notifications" && Build.VERSION.SDK_INT >= 26 -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        which == "battery" -> Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        which == "volume" -> Intent(Settings.ACTION_SOUND_SETTINGS)
        else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
      }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { context.startActivity(intent) }.onFailure {
        context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      Unit
    }
  }

  companion object {
    private var current = WeakReference<WakeAlarmModule>(null)
    fun notifyChange() {
      LockScreen.update()
      runCatching { current.get()?.sendEvent("onChange", emptyMap<String, Any>()) }
    }
  }
}
