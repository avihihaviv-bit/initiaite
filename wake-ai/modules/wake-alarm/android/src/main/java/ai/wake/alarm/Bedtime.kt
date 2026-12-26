package ai.wake.alarm

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat

/** An ordinary notification, written by the app in the user's language. */
object Bedtime {
  fun show(c: Context) {
    val b = AlarmStore(c).bedtime ?: return
    val manager = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val title = b.getString("title")
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel("wake_bedtime", title, NotificationManager.IMPORTANCE_DEFAULT))
    manager.notify(7003, NotificationCompat.Builder(c, "wake_bedtime").setSmallIcon(R.drawable.wake_ic_alarm).setContentTitle(title).setContentText(b.getString("body")).setAutoCancel(true).setContentIntent(Scheduler.openApp(c)).build())
  }
}
