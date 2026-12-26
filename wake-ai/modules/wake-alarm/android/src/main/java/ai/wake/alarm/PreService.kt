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
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.text.format.DateFormat
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.util.Date

/**
 * Plays the gentle sound, rising towards the main alarm. It has its own registration, its own service and its own
 * player: if anything here fails, the main alarm is still registered with the system and rings by itself.
 */
class PreService : Service() {
  data class Session(val alarmId: String, val startAt: Long, val mainAt: Long)

  private val handler = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var focus: AudioFocusRequest? = null
  private var interrupted = false

  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val main = intent?.getLongExtra("mainAt", 0) ?: 0
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED else 0
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(main), type)
    if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
    val session = Session(intent?.getStringExtra("alarmId") ?: "", intent?.getLongExtra("startAt", 0) ?: 0, main)
    val alarm = AlarmStore(this).alarms.find { it.id == session.alarmId }
    val pre = alarm?.pre
    if (pre == null || RingService.running || main <= System.currentTimeMillis()) { stopSelf(); return START_NOT_STICKY }
    current = session
    wakeLock = wakeLock ?: (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wakeai:pre")
    wakeLock?.acquire(main - System.currentTimeMillis() + 10_000)
    handler.removeCallbacksAndMessages(null)
    if (play(pre)) tick(pre, session, main - pre.minutes * 60_000L) else stopSelf()
    WakeAlarmModule.notifyChange()
    return START_NOT_STICKY
  }

  private fun tick(pre: PreAlarm, s: Session, first: Long) {
    val now = System.currentTimeMillis()
    // The main alarm stops us; this is only the case where it was switched off meanwhile.
    if (now >= s.mainAt + 3_000 || (pre.chimes && now >= s.startAt + CHIME_MS)) return stopSelf()
    val v = if (interrupted) 0f else AlarmTime.preVolume(pre.from, first, s.mainAt, now)
    runCatching { player?.setVolume(v, v) }
    handler.postDelayed({ tick(pre, s, first) }, 1000)
  }

  private fun play(pre: PreAlarm): Boolean {
    player?.release()
    player = null
    val audio = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
    // Silent during a phone call, back afterwards.
    if (Build.VERSION.SDK_INT >= 26) {
      focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(audio).setOnAudioFocusChangeListener({ change ->
        interrupted = change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
        if (interrupted) runCatching { player?.setVolume(0f, 0f) }
      }, handler).build().also { (getSystemService(AUDIO_SERVICE) as AudioManager).requestAudioFocus(it) }
    }
    val bundled = { name: String -> Uri.parse("android.resource://$packageName/raw/wake_$name") }
    val own = pre.sound.startsWith("file:")
    for (uri in listOfNotNull(pre.sound.takeIf { own }?.let(Uri::parse)?.takeIf { File(it.path ?: "").canRead() }, if (own) null else bundled(pre.sound), bundled("dawn"))) {
      val p = MediaPlayer()
      try {
        p.setAudioAttributes(audio)
        p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
        p.setDataSource(this, uri)
        p.isLooping = true
        p.setOnErrorListener { _, what, extra -> Log.e(TAG, "gentle player error $what/$extra"); stopSelf(); true }
        p.prepare()
        p.setVolume(pre.from, pre.from)
        p.start()
        player = p
        Log.i(TAG, "gentle sound playing $uri")
        return true
      } catch (e: Exception) {
        Log.e(TAG, "cannot play gentle $uri", e)
        p.release()
      }
    }
    return false
  }

  private fun notification(main: Long): Notification {
    if (Build.VERSION.SDK_INT >= 26) (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(
      NotificationChannel(CHANNEL, getString(R.string.wake_pre_channel), NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null) }
    )
    val stop = PendingIntent.getService(this, 3, Intent(this, PreService::class.java).setAction(ACTION_STOP).putExtra("mainAt", main), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.wake_ic_alarm)
      .setContentTitle(getString(R.string.wake_pre_title, DateFormat.getTimeFormat(this).format(Date(main))))
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setOngoing(true)
      .setContentIntent(Scheduler.openApp(this))
      .addAction(0, getString(R.string.wake_pre_stop), stop)
      .build()
  }

  override fun onDestroy() {
    current = null
    handler.removeCallbacksAndMessages(null)
    player?.release()
    player = null
    if (Build.VERSION.SDK_INT >= 26) focus?.let { (getSystemService(AUDIO_SERVICE) as AudioManager).abandonAudioFocusRequest(it) }
    wakeLock?.takeIf { it.isHeld }?.release()
    WakeAlarmModule.notifyChange()
    super.onDestroy()
  }

  companion object {
    private const val CHANNEL = "wake_gentle"
    private const val NOTIFICATION_ID = 7002
    private const val ACTION_STOP = "stop"
    private const val CHIME_MS = 20_000L
    @Volatile var current: Session? = null

    fun start(c: Context, alarmId: String, startAt: Long, mainAt: Long) =
      ContextCompat.startForegroundService(c, Intent(c, PreService::class.java).putExtra("alarmId", alarmId).putExtra("startAt", startAt).putExtra("mainAt", mainAt))
    fun stop(c: Context) { if (current != null) c.stopService(Intent(c, PreService::class.java)) }
  }
}
