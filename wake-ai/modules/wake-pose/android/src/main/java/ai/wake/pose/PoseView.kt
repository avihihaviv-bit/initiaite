package ai.wake.pose

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import android.util.Log
import android.view.ViewGroup
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/** Camera preview plus on-device pose detection. Frames are analysed in memory and never saved or sent. */
@SuppressLint("ViewConstructor")
class PoseView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPose by EventDispatcher()
  private val onFailure by EventDispatcher()
  private val preview = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private var facing = CameraSelector.LENS_FACING_FRONT
  private var provider: ProcessCameraProvider? = null
  private var worker: ExecutorService? = null
  private var attached = false
  // Both used only on the worker thread.
  private var landmarker: PoseLandmarker? = null
  private var broken = false

  init { addView(preview, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)) }

  fun setFacing(value: String) {
    val next = if (value == "back") CameraSelector.LENS_FACING_BACK else CameraSelector.LENS_FACING_FRONT
    if (next != facing) { facing = next; if (attached) bind() }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    attached = true
    worker = Executors.newSingleThreadExecutor()
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      runCatching { provider = future.get(); if (attached) bind() }.onFailure { fail(it) }
    }, ContextCompat.getMainExecutor(context))
  }

  override fun onDetachedFromWindow() {
    attached = false
    provider?.unbindAll()
    worker?.run { execute { landmarker?.close(); landmarker = null }; shutdown() }
    worker = null
    super.onDetachedFromWindow()
  }

  private fun bind() {
    val owner = appContext.currentActivity as? LifecycleOwner ?: return fail(IllegalStateException("No activity"))
    val p = provider ?: return
    val executor = worker ?: return
    try {
      var lens = CameraSelector.Builder().requireLensFacing(facing).build()
      if (!p.hasCamera(lens)) lens = if (facing == CameraSelector.LENS_FACING_FRONT) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
      val show = Preview.Builder().build().also { it.surfaceProvider = preview.surfaceProvider }
      val analysis = ImageAnalysis.Builder()
        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
        .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
        .build()
      analysis.setAnalyzer(executor, ::analyze)
      p.unbindAll()
      p.bindToLifecycle(owner, lens, show, analysis)
    } catch (e: Exception) { fail(e) }
  }

  private fun analyze(image: ImageProxy) {
    try {
      if (broken) return
      val detector = landmarker ?: create().also { landmarker = it }
      val upright = image.toBitmap().let { b ->
        val turn = image.imageInfo.rotationDegrees
        if (turn == 0) b else Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(turn.toFloat()) }, true)
      }
      val now = SystemClock.uptimeMillis()
      val body = detector.detectForVideo(BitmapImageBuilder(upright).build(), now).landmarks().firstOrNull()
      val points = body?.flatMap { listOf(it.x().toDouble(), it.y().toDouble(), it.visibility().orElse(0f).toDouble()) } ?: emptyList()
      val event = mapOf("points" to points, "aspect" to upright.width.toDouble() / upright.height, "t" to now.toDouble())
      post { if (attached) onPose(event) }
    } catch (e: Throwable) { // a missing native library is an Error, not an Exception
      broken = true
      post { fail(e) }
    } finally {
      image.close()
    }
  }

  private fun create() = PoseLandmarker.createFromOptions(
    context,
    PoseLandmarker.PoseLandmarkerOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_lite.task").build())
      .setRunningMode(RunningMode.VIDEO)
      .setNumPoses(1)
      .build()
  )

  private fun fail(e: Throwable) { Log.e("WakePose", "camera or pose detection failed", e); onFailure(mapOf("message" to (e.message ?: e.javaClass.simpleName))) }

  // React Native does not lay out children added natively.
  override fun requestLayout() {
    super.requestLayout()
    post { measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)); layout(left, top, right, bottom) }
  }
}
