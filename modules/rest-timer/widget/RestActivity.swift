import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

/// The part of the app that iOS draws on the lock screen and in the Dynamic Island, without starting the app.
@main
struct RestWidgets: WidgetBundle {
  var body: some Widget { RestActivity() }
}

struct RestActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RestActivityAttributes.self) { context in
      LockScreen(rest: context.state, isOver: context.isStale)
        .activityBackgroundTint(Color.ground)
        .activitySystemActionForegroundColor(Color.ink)
    } dynamicIsland: { context in
      let rest = context.state
      let isOver = context.isStale
      return DynamicIsland {
        // The camera leaves little room beside it, so what comes next goes under it.
        DynamicIslandExpandedRegion(.leading) {
          Text(isOver ? "Rest over" : "Rest").font(.big(20)).frame(maxHeight: .infinity).padding(.leading, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Countdown(rest: rest, isOver: isOver).font(.big(30)).frame(maxHeight: .infinity).padding(.trailing, 6)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 10) {
            Next(rest: rest)
            if !isOver { Actions() }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, 6)
        }
      } compactLeading: {
        Image(systemName: "timer").accessibilityLabel("Rest")
      } compactTrailing: {
        Countdown(rest: rest, isOver: isOver).frame(maxWidth: 48)
      } minimal: {
        Countdown(rest: rest, isOver: isOver).font(.caption2)
      }
      .keylineTint(.white)
    }
  }
}

/// The card on the lock screen. The line on top gets shorter as the rest passes, like the one in the app.
private struct LockScreen: View {
  let rest: RestActivityAttributes.ContentState
  let isOver: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if !isOver {
        ProgressView(timerInterval: rest.startedAt...rest.endsAt, countsDown: true) {
          EmptyView()
        } currentValueLabel: {
          EmptyView()
        }
        .tint(Color.ink)
      }
      HStack(alignment: .center, spacing: 16) {
        VStack(alignment: .leading, spacing: 2) {
          if isOver { Text("Rest over").font(.big(20)) }
          Next(rest: rest)
        }
        Spacer(minLength: 0)
        if !isOver { Countdown(rest: rest, isOver: false).font(.big(40)).frame(maxWidth: 130) }
      }
      if !isOver { Actions() }
    }
    .padding(16)
    .foregroundStyle(Color.ink)
  }
}

/// What comes after the rest.
private struct Next: View {
  let rest: RestActivityAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("Next: \(rest.title)").font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
      Text(rest.text).font(.subheadline).opacity(0.7).lineLimit(1).minimumScaleFactor(0.7)
    }
  }
}

/// The time left. iOS counts down by itself.
private struct Countdown: View {
  let rest: RestActivityAttributes.ContentState
  let isOver: Bool

  var body: some View {
    if isOver {
      Image(systemName: "checkmark").accessibilityLabel("Rest over")
    } else {
      Text(timerInterval: rest.startedAt...rest.endsAt, countsDown: true)
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
  }
}

/// The same two buttons as in the app. Before iOS 17, the lock screen can't have any.
private struct Actions: View {
  var body: some View {
    if #available(iOS 17.0, *) {
      HStack(spacing: 10) {
        Button(intent: RestLongerIntent()) { Text("+30 s").frame(maxWidth: .infinity) }
          .accessibilityLabel("Rest 30 seconds longer")
        Button(intent: SkipRestIntent()) { Text("Skip").frame(maxWidth: .infinity) }
          .accessibilityLabel("Skip the rest")
      }
      .font(.subheadline.weight(.bold))
      .buttonStyle(.bordered)
      .tint(Color.primary)
    }
  }
}

extension Font {
  /// Close to the lettering of the numbers in the app.
  fileprivate static func big(_ size: CGFloat) -> Font { .system(size: size, weight: .black) }
}

extension Color {
  // The app's own chalk and ink, from src/theme.ts.
  fileprivate static let ground = Color(light: 0xF4F5F3, dark: 0x232629)
  fileprivate static let ink = Color(light: 0x1C1F22, dark: 0xF4F5F3)

  fileprivate init(light: Int, dark: Int) {
    self.init(uiColor: UIColor { UIColor(rgb: $0.userInterfaceStyle == .dark ? dark : light) })
  }
}

extension UIColor {
  fileprivate convenience init(rgb: Int) {
    let part = { (shift: Int) in CGFloat(rgb >> shift & 0xFF) / 255 }
    self.init(red: part(16), green: part(8), blue: part(0), alpha: 1)
  }
}
