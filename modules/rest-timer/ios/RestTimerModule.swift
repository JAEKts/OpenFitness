import ExpoModulesCore
import UserNotifications

/// What the TypeScript side can call. See index.ts.
public final class RestTimerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RestTimer")
    Events("onChange")

    Function("start") { (seconds: Int, title: String, text: String) in
      RestTimer.start(seconds: seconds, title: title, text: text)
    }
    Function("add") { (seconds: Int) in
      RestTimer.add(seconds: seconds)
    }
    Function("stop") {
      RestTimer.stop()
    }
    Function("current") { () -> [String: Any]? in
      RestTimer.current().map { rest in
        [
          "startedAt": rest.startedAt.timeIntervalSince1970 * 1000,
          "endsAt": rest.endsAt.timeIntervalSince1970 * 1000,
          "title": rest.title,
          "text": rest.text
        ]
      }
    }
    // iOS asks once. Until then it keeps no notification, so the one for this rest is made again.
    AsyncFunction("askToNotify") { () async in
      let center = UNUserNotificationCenter.current()
      guard await center.notificationSettings().authorizationStatus == .notDetermined else { return }
      if (try? await center.requestAuthorization(options: [.alert, .sound])) == true {
        RestTimer.add(seconds: 0)
      }
    }

    OnCreate {
      RestTimer.onChange = { [weak self] in self?.sendEvent("onChange") }
    }
    OnDestroy {
      RestTimer.onChange = nil
    }
    OnAppBecomesActive {
      RestTimer.tidyUp()
    }
  }
}
