package ai.wake.focus

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.text.format.DateFormat
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.Date

/** While a block is running, watches which app is in front and covers the ones the user chose. It reads nothing else and keeps no record. */
class FocusService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var front: String? = null
  private var readUntil = 0L
  private var cover: View? = null
  private var covered: String? = null

  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val until = Focus.blocked(this).values.maxOrNull()
    ServiceCompat.startForeground(this, 7101, notification(until ?: System.currentTimeMillis()), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0)
    if (until == null) { stopSelf(); return START_NOT_STICKY }
    if (readUntil == 0L) readUntil = System.currentTimeMillis() - 6 * 3_600_000 // which app is already open
    handler.removeCallbacksAndMessages(null)
    look()
    return START_STICKY
  }

  private fun look() {
    val now = System.currentTimeMillis()
    val blocked = Focus.blocked(this, now)
    if (blocked.isEmpty() || !Focus.ready(this)) { hide(); Focus.sync(this); return stopSelf() }
    val awake = (getSystemService(POWER_SERVICE) as PowerManager).isInteractive
    if (awake) {
      readFront(now)
      val until = front?.let { blocked[it] }
      if (until != null) show(front!!, until) else hide()
    }
    handler.postDelayed(::look, if (awake) 400 else 3_000)
  }

  private fun readFront(now: Long) {
    val events = (getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).queryEvents(readUntil, now + 1_000) ?: return
    val e = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      @Suppress("DEPRECATION")
      if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) front = e.packageName
      readUntil = maxOf(readUntil, e.timeStamp + 1)
    }
  }

  private fun show(pkg: String, until: Long) {
    if (covered == pkg) return
    hide()
    val name = runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
    val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt() }
    val line = { s: String, size: Float, color: String -> TextView(this).apply { text = s; textSize = size; setTextColor(Color.parseColor(color)); gravity = Gravity.CENTER } }
    val box = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(32), dp(48), dp(32), dp(48))
      background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(Color.parseColor("#2A2168"), Color.parseColor("#12204F"), Color.parseColor("#080B16")))
      layoutDirection = View.LAYOUT_DIRECTION_LOCALE
      runCatching { addView(ImageView(this@FocusService).apply { setImageDrawable(packageManager.getApplicationIcon(pkg)); alpha = 0.6f }, LinearLayout.LayoutParams(dp(72), dp(72))) }
      addView(line(getString(R.string.focus_blocked, name), 26f, "#F1F3FF").apply { setPadding(0, dp(24), 0, dp(8)) })
      addView(line(getString(R.string.focus_until, DateFormat.getTimeFormat(context).format(Date(until))), 16f, "#9CA6CB"))
      addView(Button(this@FocusService).apply {
        text = getString(R.string.focus_home); isAllCaps = false; textSize = 16f; setTextColor(Color.WHITE)
        background = GradientDrawable().apply { cornerRadius = dp(16).toFloat(); setColor(Color.parseColor("#6D5BF2")) }
        setPadding(dp(24), dp(14), dp(24), dp(14))
        setOnClickListener { startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(36) })
    }
    val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
    // Not focusable: Back, Home and the status bar keep working, so nobody is locked in.
    val params = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.OPAQUE)
    try {
      (getSystemService(WINDOW_SERVICE) as WindowManager).addView(box, params)
      cover = box
      covered = pkg
      Log.i(TAG, "covered $pkg")
    } catch (e: Exception) { Log.e(TAG, "could not cover $pkg", e) }
  }
  private fun hide() {
    cover?.let { runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) }; Log.i(TAG, "uncovered $covered") }
    cover = null
    covered = null
  }

  private fun notification(until: Long): Notification {
    if (Build.VERSION.SDK_INT >= 26) (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(NotificationChannel("wake_focus", getString(R.string.focus_channel), NotificationManager.IMPORTANCE_LOW))
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 5, it, PendingIntent.FLAG_IMMUTABLE) }
    return NotificationCompat.Builder(this, "wake_focus")
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setContentTitle(getString(R.string.focus_running, DateFormat.getTimeFormat(this).format(Date(until))))
      .setPriority(NotificationCompat.PRIORITY_LOW).setOngoing(true).setContentIntent(open).build()
  }

  override fun onDestroy() { handler.removeCallbacksAndMessages(null); hide(); super.onDestroy() }
}
