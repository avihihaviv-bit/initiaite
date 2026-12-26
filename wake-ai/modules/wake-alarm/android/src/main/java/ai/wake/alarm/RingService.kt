package ai.wake.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.io.File

/** Owns the sound. It runs without the UI, so the alarm rings even if the app never manages to open. */
class RingService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var volume = 1f
  private var level = 1f

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val store = AlarmStore(this)
    val ring = store.ringing
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(ring), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED else 0)
    when {
      ring == null || intent?.action == ACTION_STOP -> { stopSelf(); return START_NOT_STICKY }
      intent?.action == ACTION_SNOOZE -> { if (snooze(this)) return START_NOT_STICKY }
      intent?.action == ACTION_LEVEL -> setLevel(intent.getFloatExtra("level", 1f))
      else -> begin(ring, store.alarms.find { it.id == ring.alarmId })
    }
    return START_STICKY
  }

  private fun begin(ring: Ring, alarm: StoredAlarm?) {
    running = true
    PreService.stop(this)
    handler.removeCallbacksAndMessages(null)
    if (wakeLock == null) {
      wakeLock = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wakeai:ring").apply { acquire(MAX_RING_MS + 60_000) }
    }
    val gentle = alarm?.gentle ?: false
    volume = if (gentle) 0.15f else 1f
    play(alarm?.sound ?: "aurora")
    if (gentle) ramp()
    if (alarm?.vibrate != false) vibrate()
    // Never ring forever in an empty house. This is recorded as missed, with no penalty.
    handler.postDelayed({ AlarmStore(this).run { log("missed", ring); ringing = null }; WakeAlarmModule.notifyChange(); stopSelf() }, MAX_RING_MS)
    WakeAlarmModule.notifyChange()
  }

  private fun play(sound: String) {
    player?.release()
    player = null
    val bundled = { name: String -> Uri.parse("android.resource://$packageName/raw/wake_$name") }
    // A personal file may be deleted, corrupt, or still encrypted before first unlock.
    val sources = listOfNotNull(sound.takeIf { it.startsWith("file:") }?.let(Uri::parse)?.takeIf { File(it.path ?: "").canRead() }, bundled(if (sound.startsWith("file:")) "aurora" else sound), bundled("pulse"))
    for (uri in sources) {
      val p = MediaPlayer()
      try {
        p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
        p.setDataSource(this, uri)
        p.isLooping = true
        p.setOnErrorListener { _, what, extra -> Log.e(TAG, "player error $what/$extra"); if (sound != "pulse") play("pulse"); true }
        p.prepare()
        p.setVolume(volume, volume)
        p.start()
        player = p
        Log.i(TAG, "playing $uri")
        return
      } catch (e: Exception) {
        Log.e(TAG, "cannot play $uri", e)
        p.release()
      }
    }
  }

  private fun ramp() {
    handler.postDelayed({
      volume = minOf(1f, volume + 0.05f)
      apply()
      if (volume < 1f) ramp()
    }, 1500)
  }
  private fun apply() { val v = volume * level; runCatching { player?.setVolume(v, v) } }

  private val restore = Runnable { setLevel(1f) }
  /**
   * Turned down while the user is actively doing the challenge. The UI must keep renewing this:
   * if it stops (user gave up, app crashed, phone put down) full volume comes back by itself.
   */
  private fun setLevel(value: Float) {
    val was = level
    level = value.coerceIn(0f, 1f)
    apply()
    handler.removeCallbacks(restore)
    if (level < 1f) {
      vibrator()?.cancel()
      handler.postDelayed(restore, LEVEL_EXPIRES_MS)
    } else if (was < 1f && AlarmStore(this).let { s -> s.alarms.find { it.id == s.ringing?.alarmId }?.vibrate } != false) vibrate()
  }

  @Suppress("DEPRECATION")
  private fun vibrator() = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
  private fun vibrate() {
    val pattern = longArrayOf(0, 500, 400, 500, 1200)
    val audio = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
    @Suppress("DEPRECATION")
    if (Build.VERSION.SDK_INT >= 26) vibrator()?.vibrate(VibrationEffect.createWaveform(pattern, 0), audio) else vibrator()?.vibrate(pattern, 0, audio)
  }

  private fun notification(ring: Ring?): Notification {
    channel(this)
    val open = Scheduler.openApp(this)
    val b = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.wake_ic_alarm)
      .setContentTitle(ring?.label?.ifBlank { null } ?: getString(R.string.wake_alarm_title))
      .setContentText(getString(if (ring?.hasChallenge == true) R.string.wake_alarm_challenge else R.string.wake_alarm_open))
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setOngoing(true)
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
    if (ring != null && ring.snoozes < ring.snoozeMax) {
      b.addAction(0, getString(R.string.wake_alarm_snooze), PendingIntent.getService(this, 2, Intent(this, RingService::class.java).setAction(ACTION_SNOOZE), PendingIntent.FLAG_IMMUTABLE))
    }
    return b.build()
  }

  override fun onDestroy() {
    running = false
    handler.removeCallbacksAndMessages(null)
    player?.release()
    player = null
    vibrator()?.cancel()
    wakeLock?.takeIf { it.isHeld }?.release()
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    const val MAX_RING_MS = 20 * 60_000L
    const val CHANNEL = "wake_ringing"
    private const val NOTIFICATION_ID = 7001
    private const val ACTION_STOP = "stop"
    private const val ACTION_SNOOZE = "snooze"
    private const val ACTION_LEVEL = "level"
    private const val LEVEL_EXPIRES_MS = 20_000L
    @Volatile var running = false

    fun channel(c: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      (c.getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
        NotificationChannel(CHANNEL, c.getString(R.string.wake_alarm_channel), NotificationManager.IMPORTANCE_HIGH).apply {
          setSound(null, null) // the service plays the sound itself, on the alarm stream
          enableVibration(false)
          lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
      )
    }
    fun start(c: Context) = ContextCompat.startForegroundService(c, Intent(c, RingService::class.java))
    fun level(c: Context, level: Float) { if (running) c.startService(Intent(c, RingService::class.java).setAction(ACTION_LEVEL).putExtra("level", level)) }

    fun finish(c: Context): Boolean {
      val store = AlarmStore(c)
      val ring = store.ringing ?: return false
      store.log("dismissed", ring)
      store.ringing = null
      c.stopService(Intent(c, RingService::class.java))
      WakeAlarmModule.notifyChange()
      return true
    }
    fun snooze(c: Context): Boolean {
      val store = AlarmStore(c)
      val ring = store.ringing ?: return false
      if (ring.snoozes >= ring.snoozeMax) return false
      val minutes = store.alarms.find { it.id == ring.alarmId }?.snoozeMinutes ?: 5
      val next = ring.copy(snoozes = ring.snoozes + 1)
      store.snoozed = next to System.currentTimeMillis() + minutes * 60_000L
      store.ringing = null
      store.log("snoozed", next)
      Scheduler.sync(c)
      c.stopService(Intent(c, RingService::class.java))
      WakeAlarmModule.notifyChange()
      return true
    }
  }
}
