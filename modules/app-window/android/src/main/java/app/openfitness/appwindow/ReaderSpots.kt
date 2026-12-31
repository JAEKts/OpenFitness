package app.openfitness.appwindow

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityNodeInfo
import java.lang.ref.WeakReference

/** Whether a screen reader is on. */
private fun isReading(context: Context): Boolean =
  (context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager).isTouchExplorationEnabled

/** Has a screen reader go on from this view, which it then says. False when it can't. */
fun readFrom(view: View): Boolean =
  view.isShown && view.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null)

/**
 * The same on a page that's coming in sight. A moment after the last page is gone, the reader starts at the top of the
 * new one by itself. This waits for that, or it would be undone.
 */
fun readFrom(view: View, page: View, tries: Int = 30) {
  if (!isReading(page.context)) return
  if (findSpot(page) != null || tries == 0) {
    readFrom(view)
  } else {
    page.postDelayed({ readFrom(view, page, tries - 1) }, 50)
  }
}

/** The view in here that a screen reader is on. */
private fun findSpot(view: View): View? {
  if (view.isAccessibilityFocused) return view
  if (view is ViewGroup) {
    for (i in 0 until view.childCount) findSpot(view.getChildAt(i))?.let { return it }
  }
  return null
}

/**
 * Where a screen reader was on every page that has others on top of it, the last one opened at the end. Android
 * doesn't keep that, and would start at the top of a page again when you come back to it.
 */
class ReaderSpots {
  private val spots = ArrayDeque<Pair<String, WeakReference<View>?>>()

  fun keep(page: String, window: View) {
    if (isReading(window.context)) spots.addLast(page to findSpot(window)?.let { WeakReference(it) })
  }

  fun take(page: String): View? {
    while (spots.isNotEmpty()) {
      val (name, spot) = spots.removeLast()
      if (name == page) return spot?.get()
      // This one was on a page that closed together with others.
    }
    return null
  }
}
