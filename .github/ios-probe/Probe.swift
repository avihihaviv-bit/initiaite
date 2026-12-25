import SwiftUI
import AlarmKit
import ActivityKit
import AppIntents
import UserNotifications

// Control experiment: the smallest possible AlarmKit app, with none of WAKE AI's code.
struct Meta: AlarmMetadata {}
struct OpenIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Open"
  static var openAppWhenRun: Bool = true
  func perform() async throws -> some IntentResult { .result() }
}

@main struct Probe: App {
  @State var status = "starting"
  var body: some Scene {
    WindowGroup {
      Text(status).task {
        do {
          let state = try await AlarmManager.shared.requestAuthorization()
          guard state == .authorized else { status = "denied"; return }
          if UserDefaults.standard.bool(forKey: "notify") { status = "asking"; _ = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) }
          for a in try AlarmManager.shared.alarms { try AlarmManager.shared.cancel(id: a.id) }
          let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("Sounds")
          try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
          let copy = library.appendingPathComponent("copied.wav")
          if !FileManager.default.fileExists(atPath: copy.path), let from = Bundle.main.url(forResource: "wake_aurora", withExtension: "wav") { try FileManager.default.copyItem(at: from, to: copy) }
          let sound = UserDefaults.standard.string(forKey: "sound") ?? "default"
          let secondary = UserDefaults.standard.bool(forKey: "secondary"), intents = UserDefaults.standard.bool(forKey: "intents")
          let stop = AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle")
          let alert = secondary
            ? AlarmPresentation.Alert(title: "Probe alarm", stopButton: stop, secondaryButton: AlarmButton(text: "Open", textColor: .white, systemImageName: "sparkles"), secondaryButtonBehavior: .custom)
            : AlarmPresentation.Alert(title: "Probe alarm", stopButton: stop)
          let attributes = AlarmAttributes<Meta>(presentation: AlarmPresentation(alert: alert), metadata: Meta(), tintColor: .blue)
          let configuration = AlarmManager.AlarmConfiguration<Meta>(
            countdownDuration: nil, schedule: .fixed(Date().addingTimeInterval(40)), attributes: attributes,
            stopIntent: intents ? OpenIntent() : nil, secondaryIntent: intents && secondary ? OpenIntent() : nil,
            sound: sound == "default" ? .default : .named(sound))
          _ = try await AlarmManager.shared.schedule(id: UUID(), configuration: configuration)
          let file = Bundle.main.url(forResource: "wake_aurora", withExtension: "wav") != nil
          print("PROBE sound=\(sound) inBundle=\(file) args=\(CommandLine.arguments)")
          status = "scheduled"
        } catch { status = "error \(error)" }
      }
    }
  }
}
