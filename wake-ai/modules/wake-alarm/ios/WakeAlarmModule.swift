import AVFoundation
import ExpoModulesCore
import UIKit
import UserNotifications

struct NotificationInput: Codable {
  let id: String
  let alarmId: String
  let weekday: Int?
  let year: Int?
  let month: Int?
  let day: Int?
  let hour: Int
  let minute: Int
  let second: Int
  let title: String
  let body: String
  let sound: String
}

struct ScheduleInput: Codable {
  let alarms: [AlarmInput]
  /// Used when AlarmKit is authorised: only the follow-ups after the system alarm.
  let followUps: [NotificationInput]
  /// Used otherwise: the alarms themselves plus follow-ups.
  let notifications: [NotificationInput]
}

public class WakeAlarmModule: Module {
  private var player: AVAudioPlayer?
  private var preview: AVAudioPlayer?
  private var gentle = false
  private var pre: AVAudioPlayer?
  private var preTimer: Timer?
  private var level: Float = 1
  private var restore: DispatchWorkItem?

  public func definition() -> ModuleDefinition {
    Name("WakeAlarm")
    Events("onChange")

    /// Returns "alarmkit" or "notifications": which mechanism will actually ring.
    AsyncFunction("schedule") { (json: String) async throws -> String in
      let input = try JSONDecoder().decode(ScheduleInput.self, from: Data(json.utf8))
      if SystemAlarms.state == "granted" {
        do {
          try await SystemAlarms.replace(with: input.alarms)
          try await Self.replaceNotifications(input.followUps)
          return "alarmkit"
        } catch {
          SystemAlarms.cancelAll()
        }
      }
      try await Self.replaceNotifications(input.notifications)
      return "notifications"
    }

    AsyncFunction("getReliability") { () async -> [String: Any] in
      let s = await UNUserNotificationCenter.current().notificationSettings()
      let pending = await UNUserNotificationCenter.current().pendingNotificationRequests().count
      return [
        "notifications": s.authorizationStatus == .authorized,
        "notificationSound": s.soundSetting == .enabled,
        "timeSensitive": s.timeSensitiveSetting == .enabled,
        "alarmKit": SystemAlarms.state,
        "scheduled": SystemAlarms.count + pending
      ]
    }
    AsyncFunction("requestPermission") { () async -> Void in
      if SystemAlarms.isSupported { _ = await SystemAlarms.request() }
      _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
    }
    AsyncFunction("openSettings") { (_: String) in
      if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
    }.runOnQueue(.main)

    /// The gentle sound before the main alarm, while the app is open. Times are milliseconds since 1970; `every` minutes for chimes, 0 for continuous.
    AsyncFunction("startPre") { (sound: String, from: Double, start: Double, main: Double, every: Double) throws in
      self.endPre()
      try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
      try AVAudioSession.sharedInstance().setActive(true)
      let p = try Self.makePlayer(sound)
      p.numberOfLoops = -1
      p.volume = 0
      guard p.play() else { throw SoundRefused() }
      self.pre = p
      let update: () -> Void = { [weak self, weak p] in
        let now = Date().timeIntervalSince1970 * 1000
        guard now < main + 3000 else { self?.endPre(); return }
        let k = max(0, min(1, (now - start) / max(1, main - start)))
        let resting = every > 0 && (now - start).truncatingRemainder(dividingBy: every * 60_000) > 20_000
        p?.volume = resting ? 0 : Float(from + (0.8 - from) * pow(k, 1.5))
      }
      update()
      self.preTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in update() }
      UIApplication.shared.isIdleTimerDisabled = true
    }.runOnQueue(.main)
    AsyncFunction("stopPre") { self.endPre() }.runOnQueue(.main)

    /// Rings while the app is open. The playback category is audible with the silent switch on.
    AsyncFunction("startRinging") { (sound: String, gentle: Bool) throws in
      let p: AVAudioPlayer
      do {
        try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try AVAudioSession.sharedInstance().setActive(true)
        p = try Self.makePlayer(sound)
        p.numberOfLoops = -1
        self.gentle = gentle
        self.level = 1
        p.volume = gentle ? 0.15 : 1
        guard p.play() else { throw SoundRefused() }
        self.endPre()
        NSLog("WakeAlarm: app sound started")
      } catch {
        NSLog("WakeAlarm: app sound refused: \(error)")
        throw error
      }
      if gentle { p.setVolume(1, fadeDuration: 25) }
      self.player = p
      UNUserNotificationCenter.current().removeAllDeliveredNotifications()
      UIApplication.shared.isIdleTimerDisabled = true
    }.runOnQueue(.main)

    AsyncFunction("stopRinging") {
      self.restore?.cancel()
      self.player?.stop()
      self.player = nil
      UIApplication.shared.isIdleTimerDisabled = false
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }.runOnQueue(.main)

    /// Turned down during the challenge; returns to full by itself unless renewed.
    AsyncFunction("setLevel") { (value: Double) in
      self.restore?.cancel()
      self.player?.setVolume(Float(value), fadeDuration: 0.3)
      if value < 1 {
        let work = DispatchWorkItem { [weak self] in self?.player?.setVolume(1, fadeDuration: 1) }
        self.restore = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 20, execute: work)
      }
    }.runOnQueue(.main)

    AsyncFunction("preview") { (sound: String) throws in
      try AVAudioSession.sharedInstance().setCategory(.playback)
      try AVAudioSession.sharedInstance().setActive(true)
      self.preview = try Self.makePlayer(sound)
      self.preview?.numberOfLoops = -1
      self.preview?.play()
    }.runOnQueue(.main)
    AsyncFunction("previewLevel") { (value: Double) in self.preview?.volume = Float(value) }.runOnQueue(.main)
    AsyncFunction("stopPreview") {
      self.preview?.stop()
      self.preview = nil
    }.runOnQueue(.main)

    /// Notification sounds must live in Library/Sounds, be wav/aiff/caf, and last under 30 seconds.
    AsyncFunction("installSound") { (uri: URL, name: String) throws -> Bool in
      let seconds = try AVAudioPlayer(contentsOf: uri).duration
      guard seconds < 30, ["wav", "aif", "aiff", "caf"].contains(uri.pathExtension.lowercased()) else { return false }
      let dir = try FileManager.default.url(for: .libraryDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("Sounds")
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      let target = dir.appendingPathComponent(name)
      try? FileManager.default.removeItem(at: target)
      try FileManager.default.copyItem(at: uri, to: target)
      return true
    }
  }

  private func endPre() {
    preTimer?.invalidate()
    preTimer = nil
    pre?.stop()
    pre = nil
    if player == nil { UIApplication.shared.isIdleTimerDisabled = false }
  }

  private static func makePlayer(_ sound: String) throws -> AVAudioPlayer {
    if sound.hasPrefix("file:"), let url = URL(string: sound), let p = try? AVAudioPlayer(contentsOf: url) { return p }
    let name = sound.hasPrefix("file:") ? "aurora" : sound
    guard let url = Bundle.main.url(forResource: "wake_\(name)", withExtension: "wav") else { throw SoundMissing() }
    return try AVAudioPlayer(contentsOf: url)
  }

  private static func replaceNotifications(_ inputs: [NotificationInput]) async throws {
    let center = UNUserNotificationCenter.current()
    center.removeAllPendingNotificationRequests()
    for n in inputs {
      let content = UNMutableNotificationContent()
      content.title = n.title
      content.body = n.body
      content.sound = UNNotificationSound(named: UNNotificationSoundName(n.sound))
      content.interruptionLevel = .timeSensitive
      content.threadIdentifier = n.alarmId
      var when = DateComponents()
      if let weekday = n.weekday { when.weekday = weekday + 1 }
      when.year = n.year
      when.month = n.month
      when.day = n.day
      when.hour = n.hour
      when.minute = n.minute
      when.second = n.second
      let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: n.weekday != nil)
      try await center.add(UNNotificationRequest(identifier: n.id, content: content, trigger: trigger))
    }
  }
}

final class SoundMissing: Exception {
  override var reason: String { "The alarm sound is missing from the app bundle" }
}

final class SoundRefused: Exception {
  override var reason: String { "iOS did not let the app play sound right now" }
}
