package ai.wake.alarm

import android.app.Activity
import android.os.Build
import android.view.WindowManager
import java.lang.ref.WeakReference

/** Lets the app show over the lock screen, but only while an alarm is ringing. */
object LockScreen {
  private var activity = WeakReference<Activity>(null)
  fun attach(a: Activity) { activity = WeakReference(a); update() }
  fun update() {
    val a = activity.get() ?: return
    a.runOnUiThread {
      val on = AlarmStore(a).ringing != null
      if (Build.VERSION.SDK_INT >= 27) {
        a.setShowWhenLocked(on)
        a.setTurnScreenOn(on)
      } else {
        @Suppress("DEPRECATION")
        val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        if (on) a.window.addFlags(flags) else a.window.clearFlags(flags)
      }
      if (on) a.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else a.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }
}
