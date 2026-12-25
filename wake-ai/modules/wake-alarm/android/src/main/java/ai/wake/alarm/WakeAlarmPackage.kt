package ai.wake.alarm

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

// Expo autolinking finds this class by its file name.
class WakeAlarmPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> = listOf(object : ReactActivityLifecycleListener {
    override fun onCreate(activity: Activity, savedInstanceState: Bundle?) = LockScreen.attach(activity)
    override fun onResume(activity: Activity) = LockScreen.attach(activity)
  })
}
