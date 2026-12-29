import AppIntents
#if !REST_WIDGET
  internal import OpenFitnessRest // the same way as Expo's own list of modules does it, or Xcode complains
#endif

// The two buttons on the lock screen. Both the app and its lock screen part need to have them, but iOS
// always runs them in the app, so only there do they do anything.

@available(iOS 17.0, *)
struct RestLongerIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Rest 30 seconds longer"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult {
    #if !REST_WIDGET
      await RestTimer.pressed(adding: 30)
    #endif
    return .result()
  }
}

@available(iOS 17.0, *)
struct SkipRestIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Skip the rest"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult {
    #if !REST_WIDGET
      await RestTimer.pressed(adding: nil)
    #endif
    return .result()
  }
}
