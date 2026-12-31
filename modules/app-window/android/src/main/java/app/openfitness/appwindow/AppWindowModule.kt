package app.openfitness.appwindow

import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.WindowManager
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the TypeScript side can call. See index.ts. */
class AppWindowModule : Module() {
  private var hidden = false
  private var dark: Boolean? = null
  private val spots = ReaderSpots()

  override fun definition() = ModuleDefinition {
    Name("AppWindow")

    AsyncFunction("hideInRecents") { isHidden: Boolean ->
      hidden = isHidden
      appContext.currentActivity?.let(::hide)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("matchButtons") { isDark: Boolean ->
      dark = isDark
      appContext.currentActivity?.let(::matchButtons)
    }.runOnQueue(Queues.MAIN)

    // For a view, the TypeScript side gives its React tag
    AsyncFunction("readFrom") { view: View ->
      readFrom(view)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("keepSpot") { page: String ->
      appContext.currentActivity?.let { spots.keep(page, it.window.decorView) }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startPage") { page: String?, root: View, title: View? ->
      val spot = page?.let(spots::take) ?: title
      if (spot != null) readFrom(spot, root)
    }.runOnQueue(Queues.MAIN)

    // Android can start the app's window over, and a new one doesn't know about either yet.
    OnActivityEntersForeground {
      appContext.currentActivity?.let { activity ->
        activity.runOnUiThread {
          hide(activity)
          matchButtons(activity)
        }
      }
    }
  }

  private fun hide(activity: Activity) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      // Only the picture in recent apps. Screenshots still work.
      activity.setRecentsScreenshotEnabled(!hidden)
    } else if (hidden) {
      // Older versions can only do both at once.
      activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    } else {
      activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  // React Native does this when the app starts, by the phone's setting. The app can have another one.
  @Suppress("DEPRECATION")
  private fun matchButtons(activity: Activity) {
    val isDark = dark ?: return
    val window = activity.window
    // Before Android 8 the buttons are always white, on the dark strip that React Native gave them.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    // From Android 10 on, the phone draws the strip behind them by itself.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      window.navigationBarColor = if (isDark) Color.argb(0x80, 0x1b, 0x1b, 0x1b) else Color.argb(0xe6, 0xff, 0xff, 0xff)
    }
    WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = !isDark
  }
}
