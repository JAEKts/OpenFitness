import ActivityKit
import UIKit
import UserNotifications

/// A rest that's running. `title` is the set that comes after it, `text` its exercise.
struct Rest: Codable {
  let startedAt: Date
  let endsAt: Date
  let title: String
  let text: String

  var isOver: Bool { endsAt <= Date() }
}

/// The rest between two sets. iOS draws the time left and shows the notification at the end by itself, so
/// it works with the phone locked and the app asleep or closed.
public enum RestTimer {
  private static let key = "rest-timer"
  private static let overId = "rest-over"
  /// iOS only vibrates for a notification that has a sound, so this is half a second of silence.
  private static let silence = UNNotificationSound(named: UNNotificationSoundName("silence.wav"))

  /// Tells the app about a button pressed on the lock screen.
  static var onChange: (() -> Void)?

  // These two are only used on the main thread.
  private static var ending: DispatchWorkItem?
  /// Changes to the lock screen wait for the one before, so they end up there in the right order.
  private static var drawing: Task<Void, Never>?

  static func start(seconds: Int, title: String, text: String) {
    let now = Date()
    run(Rest(startedAt: now, endsAt: now.addingTimeInterval(TimeInterval(seconds)), title: title, text: text))
  }

  static func add(seconds: Int) {
    guard let rest = current() else { return }
    let endsAt = rest.endsAt.addingTimeInterval(TimeInterval(seconds))
    run(Rest(startedAt: rest.startedAt, endsAt: endsAt, title: rest.title, text: rest.text))
  }

  static func stop() {
    UserDefaults.standard.removeObject(forKey: key)
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [overId])
    center.removeDeliveredNotifications(withIdentifiers: [overId])
    onMain {
      ending?.cancel()
      draw(nil)
    }
  }

  /// A button on the lock screen: so many seconds longer, or nil to skip the rest. iOS may put the app back
  /// to sleep as soon as this is done, so it waits until the lock screen has changed.
  @MainActor
  public static func pressed(adding seconds: Int?) async {
    if let seconds { add(seconds: seconds) } else { stop() }
    onChange?()
    await drawing?.value
  }

  static func current() -> Rest? {
    guard let rest = saved(), !rest.isOver else { return nil }
    return rest
  }

  /// With the app open, it shows the end of a rest itself, and nothing needs to stay on the lock screen.
  static func tidyUp() {
    guard let rest = saved(), rest.isOver, UIApplication.shared.applicationState == .active else { return }
    stop()
  }

  private static func saved() -> Rest? {
    UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(Rest.self, from: $0) }
  }

  private static func run(_ rest: Rest) {
    UserDefaults.standard.set(try? JSONEncoder().encode(rest), forKey: key)

    let left = max(1, rest.endsAt.timeIntervalSinceNow)
    let note = UNMutableNotificationContent()
    note.title = "Rest over"
    note.body = "Next: \(rest.title), \(rest.text)"
    note.sound = silence
    let center = UNUserNotificationCenter.current()
    center.removeDeliveredNotifications(withIdentifiers: [overId])
    // The same name as before, so it takes the place of one that's still waiting.
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: left, repeats: false)
    center.add(UNNotificationRequest(identifier: overId, content: note, trigger: trigger))

    onMain {
      draw(rest)
      ending?.cancel()
      let item = DispatchWorkItem { tidyUp() }
      ending = item
      DispatchQueue.main.asyncAfter(wallDeadline: .now() + left, execute: item)
    }
  }

  /// At once when it's already there, so whoever called can wait for what it started.
  private static func onMain(_ work: @escaping () -> Void) {
    if Thread.isMainThread { work() } else { DispatchQueue.main.async(execute: work) }
  }

  /// Puts the rest on the lock screen and in the Dynamic Island, or takes it off.
  private static func draw(_ rest: Rest?) {
    let before = drawing
    drawing = Task {
      await before?.value
      let shown = Activity<RestActivityAttributes>.activities
      guard let rest else {
        for activity in shown { await activity.end(nil, dismissalPolicy: .immediate) }
        return
      }
      let state = RestActivityAttributes.ContentState(
        startedAt: rest.startedAt, endsAt: rest.endsAt, title: rest.title, text: rest.text)
      // At the end it goes stale, and then it says that the rest is over.
      let content = ActivityContent(state: state, staleDate: rest.endsAt)
      if let activity = shown.first(where: { $0.activityState == .active || $0.activityState == .stale }) {
        await activity.update(content)
      } else if ActivityAuthorizationInfo().areActivitiesEnabled {
        _ = try? Activity.request(attributes: RestActivityAttributes(), content: content)
      }
    }
  }
}
