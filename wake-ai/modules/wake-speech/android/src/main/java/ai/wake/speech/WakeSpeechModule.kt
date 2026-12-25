package ai.wake.speech

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Listens only between start and stop, while its screen is open. */
class WakeSpeechModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var recognizer: SpeechRecognizer? = null

  private fun onDevice() = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

  override fun definition() = ModuleDefinition {
    Name("WakeSpeech")
    Events("onResult", "onEnd")

    Function("isAvailable") { SpeechRecognizer.isRecognitionAvailable(context) || onDevice() }
    AsyncFunction("requestPermission") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.RECORD_AUDIO)
    }
    /** Resolves true when recognition stays on this device. */
    AsyncFunction("start") { locale: String, allowNetwork: Boolean ->
      recognizer?.destroy()
      val local = onDevice() && !allowNetwork
      val r = if (local && Build.VERSION.SDK_INT >= 31) SpeechRecognizer.createOnDeviceSpeechRecognizer(context) else SpeechRecognizer.createSpeechRecognizer(context)
      recognizer = r
      r.setRecognitionListener(object : RecognitionListener {
        private fun send(b: Bundle?, final: Boolean) {
          val text = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
          sendEvent("onResult", mapOf("text" to text, "final" to final))
        }
        override fun onPartialResults(partialResults: Bundle?) = send(partialResults, false)
        override fun onResults(results: Bundle?) { send(results, true); sendEvent("onEnd", mapOf("error" to null)) }
        override fun onError(error: Int) = sendEvent("onEnd", mapOf("error" to when (error) {
          SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no_match"
          SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission"
          12, 13 -> "language" // ERROR_LANGUAGE_NOT_SUPPORTED / UNAVAILABLE, API 31+
          else -> "failed"
        }))
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
      })
      r.startListening(
        Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
          .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
          .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, !allowNetwork)
      )
      local
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("stop") { recognizer?.destroy(); recognizer = null }.runOnQueue(Queues.MAIN)
  }
}
