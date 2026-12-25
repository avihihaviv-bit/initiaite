import AVFoundation
import ExpoModulesCore
import Speech

/// Listens only between start and stop, while its screen is open.
public class WakeSpeechModule: Module {
  private let engine = AVAudioEngine()
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?

  public func definition() -> ModuleDefinition {
    Name("WakeSpeech")
    Events("onResult", "onEnd")

    Function("isAvailable") { SFSpeechRecognizer()?.isAvailable ?? false }

    AsyncFunction("requestPermission") { () async -> [String: Any] in
      let mic = await withCheckedContinuation { c in AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) } }
      guard mic else { return ["granted": false] }
      let speech = await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) } }
      return ["granted": speech]
    }

    /// Resolves true when recognition stays on this device.
    AsyncFunction("start") { (locale: String, allowNetwork: Bool) throws -> Bool in
      self.finish()
      guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)), recognizer.isAvailable else { throw LanguageUnavailable() }
      let local = recognizer.supportsOnDeviceRecognition
      guard local || allowNetwork else { throw LanguageUnavailable() }
      let audio = AVAudioSession.sharedInstance()
      try audio.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP])
      try audio.setActive(true)
      let request = SFSpeechAudioBufferRecognitionRequest()
      request.shouldReportPartialResults = true
      request.requiresOnDeviceRecognition = local
      let input = self.engine.inputNode
      input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buffer, _ in request.append(buffer) }
      self.engine.prepare()
      try self.engine.start()
      self.request = request
      self.task = recognizer.recognitionTask(with: request) { [weak self] result, error in
        DispatchQueue.main.async {
          guard let self, self.request === request else { return }
          if let result { self.sendEvent("onResult", ["text": result.bestTranscription.formattedString, "final": result.isFinal]) }
          if error != nil || result?.isFinal == true {
            self.finish()
            self.sendEvent("onEnd", ["error": error == nil ? nil : "no_match"])
          }
        }
      }
      return local
    }.runOnQueue(.main)

    AsyncFunction("stop") { self.finish() }.runOnQueue(.main)
    OnDestroy { self.finish() }
  }

  private func finish() {
    if engine.isRunning {
      engine.stop()
      engine.inputNode.removeTap(onBus: 0)
      try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
    }
    request?.endAudio()
    request = nil
    task?.cancel()
    task = nil
  }
}

final class LanguageUnavailable: Exception {
  override var reason: String { "Speech recognition is not available in this language on this device" }
}
