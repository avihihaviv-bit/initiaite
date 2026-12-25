import SwiftUI
import AlarmKit
import ActivityKit

// Control experiment: the smallest possible AlarmKit app, with none of WAKE AI's code.
struct Meta: AlarmMetadata {}

@main struct Probe: App {
  @State var status = "starting"
  var body: some Scene {
    WindowGroup {
      Text(status).task {
        do {
          let state = try await AlarmManager.shared.requestAuthorization()
          guard state == .authorized else { status = "denied"; return }
          for a in try AlarmManager.shared.alarms { try AlarmManager.shared.cancel(id: a.id) }
          let sound = UserDefaults.standard.string(forKey: "sound") ?? "default"
          let alert = AlarmPresentation.Alert(title: "Probe alarm", stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle"))
          let attributes = AlarmAttributes<Meta>(presentation: AlarmPresentation(alert: alert), metadata: Meta(), tintColor: .blue)
          let configuration = AlarmManager.AlarmConfiguration<Meta>(
            countdownDuration: nil, schedule: .fixed(Date().addingTimeInterval(40)), attributes: attributes,
            sound: sound == "default" ? .default : .named(sound))
          _ = try await AlarmManager.shared.schedule(id: UUID(), configuration: configuration)
          status = "scheduled"
        } catch { status = "error \(error)" }
      }
    }
  }
}
