import ActivityKit
import Foundation

/// What the app tells the lock screen. Both have their own copy of this type, made from this one file, and
/// iOS matches them by name.
struct RestActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    let startedAt: Date
    let endsAt: Date
    /// What comes after the rest, in two parts: "Set 3, 225 lb × 5" and "Squat (Barbell)".
    let title: String
    let text: String
  }
}
