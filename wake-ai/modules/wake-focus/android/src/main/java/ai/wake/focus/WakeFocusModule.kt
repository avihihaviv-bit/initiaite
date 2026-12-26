package ai.wake.focus

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

class WakeFocusModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("WakeFocus")

    AsyncFunction("status") { mapOf("usage" to Focus.hasUsage(context), "overlay" to Focus.hasOverlay(context), "active" to (Focus.ready(context) && Focus.blocked(context).isNotEmpty())) }
    AsyncFunction("openSettings") { which: String ->
      val pkg = Uri.parse("package:${context.packageName}")
      val list = if (which == "usage") listOf(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, pkg), Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) else listOf(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg))
      list.firstOrNull { runCatching { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess }
      Unit
    }
    /** Apps with an icon in the launcher, except the ones that can never be blocked. */
    AsyncFunction("listApps") {
      val pm = context.packageManager
      val keep = Focus.protectedApps(context)
      pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { it.activityInfo.applicationInfo }.distinctBy { it.packageName }.filter { it.packageName !in keep }.map { info ->
        val icon = runCatching {
          val b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888)
          pm.getApplicationIcon(info).apply { setBounds(0, 0, 96, 96) }.draw(Canvas(b))
          ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray().let { "data:image/png;base64," + Base64.encodeToString(it, Base64.NO_WRAP) }
        }.getOrNull()
        mapOf("id" to info.packageName, "name" to pm.getApplicationLabel(info).toString(), "icon" to icon)
      }.sortedBy { (it["name"] as String).lowercase() }
    }
    AsyncFunction("setRules") { json: String -> Focus.save(context, json); Focus.sync(context) }
  }
}
