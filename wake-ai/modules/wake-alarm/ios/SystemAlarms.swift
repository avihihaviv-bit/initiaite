import Foundation
import SwiftUI
#if canImport(AlarmKit)
import AlarmKit
import AppIntents
import ActivityKit

@available(iOS 26.0, *)
struct WakeMetadata: AlarmMetadata {}

/// "Stop" on the system alarm also opens the app, which then asks for the challenge.
/// iOS always lets people stop a system alarm, so this is a prompt and not a lock.
@available(iOS 26.0, *)
public struct OpenWakeIntent: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Open WAKE AI"
  public static var openAppWhenRun: Bool = true
  public init() {}
  public func perform() async throws -> some IntentResult { .result() }
}
#endif

struct AlarmInput: Codable {
  let id: String
  let label: String
  let hour: Int
  let minute: Int
  let days: [Int]
  /// Milliseconds since 1970 of the next occurrence, for one-time alarms.
  let nextAt: Double?
  let sound: String
}

enum SystemAlarms {
  static var isSupported: Bool {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) { return true }
    #endif
    return false
  }

  static var state: String {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      switch AlarmManager.shared.authorizationState {
      case .authorized: return "granted"
      case .denied: return "denied"
      default: return "undetermined"
      }
    }
    #endif
    return "unsupported"
  }

  static func request() async -> Bool {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      return (try? await AlarmManager.shared.requestAuthorization()) == .authorized
    }
    #endif
    return false
  }

  static var count: Int {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) { return (try? AlarmManager.shared.alarms.count) ?? 0 }
    #endif
    return 0
  }

  static func cancelAll() {
    #if canImport(AlarmKit)
    if #available(iOS 26.0, *) {
      for alarm in (try? AlarmManager.shared.alarms) ?? [] {
        // Cancelling alone leaves an alarm that is already ringing on the screen.
        if alarm.state == .alerting {
          do { try AlarmManager.shared.stop(id: alarm.id); NSLog("WakeAlarm: system alarm stopped") }
          catch { NSLog("WakeAlarm: could not stop the system alarm: \(error)") }
        }
        try? AlarmManager.shared.cancel(id: alarm.id)
      }
    }
    #endif
  }

  #if canImport(AlarmKit)
  /// The iOS 26.5 simulator's home screen crashes when a system alarm plays any sound file, from any app
  /// (-[AVAudioSession reporterID]: unrecognized selector), which also removes the alarm. Phones get the chosen sound.
  @available(iOS 26.0, *)
  private static func alertSound(_ name: String) -> AlertConfiguration.AlertSound {
    #if targetEnvironment(simulator)
    return .default
    #else
    return .named(name)
    #endif
  }
  #endif

  /// Schedules everything or throws, so the caller can fall back to notifications.
  static func replace(with inputs: [AlarmInput]) async throws {
    cancelAll()
    #if canImport(AlarmKit)
    guard #available(iOS 26.0, *) else { return }
    let weekdays: [Locale.Weekday] = [.sunday, .monday, .tuesday, .wednesday, .thursday, .friday, .saturday]
    for input in inputs {
      guard let id = UUID(uuidString: input.id) else { continue }
      let schedule: AlarmKit.Alarm.Schedule
      if input.days.isEmpty {
        guard let next = input.nextAt else { continue }
        schedule = .fixed(Date(timeIntervalSince1970: next / 1000))
      } else {
        schedule = .relative(.init(
          time: .init(hour: input.hour, minute: input.minute),
          repeats: .weekly(input.days.map { weekdays[$0] })
        ))
      }
      let title: LocalizedStringResource = input.label.isEmpty ? "WAKE AI" : "\(input.label)"
      let alert = AlarmPresentation.Alert(
        title: title,
        stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle"),
        secondaryButton: AlarmButton(text: "Open", textColor: .white, systemImageName: "sparkles"),
        secondaryButtonBehavior: .custom
      )
      let attributes = AlarmAttributes<WakeMetadata>(presentation: AlarmPresentation(alert: alert), metadata: WakeMetadata(), tintColor: Color.indigo)
      let configuration = AlarmManager.AlarmConfiguration<WakeMetadata>(
        countdownDuration: nil,
        schedule: schedule,
        attributes: attributes,
        stopIntent: OpenWakeIntent(),
        secondaryIntent: OpenWakeIntent(),
        sound: alertSound(input.sound)
      )
      _ = try await AlarmManager.shared.schedule(id: id, configuration: configuration)
    }
    #endif
  }
}
