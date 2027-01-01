package app.openfitness.homewidget

import android.content.Context
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** Today on the home screen: what's left of the calories, protein, carbs and fat, with the bar from the app. */
class DayWidget : HomeWidget("data") {
  override fun draw(context: Context, size: Bundle, saved: String?): RemoteViews {
    val data = saved?.let { WidgetData(JSONObject(it)) }
    val picture = Picture(context, R.layout.day_widget, size, data?.colors)
    val views = picture.views
    picture.opens(R.id.widget, "")
    picture.opens(R.id.add, "add-food")
    if (data == null) {
      picture.text(R.id.kcal_text, context.getString(R.string.widget_first), 14 * picture.zoom) { it.quiet }
      picture.color(R.id.add, "setColorFilter") { it.ink }
      for (id in intArrayOf(R.id.kcal, R.id.macros, R.id.bar_beside, R.id.bar_below)) picture.show(id, false)
      return views
    }

    // How much of the room each part takes, in dp.
    val today = data.today()
    val (width, height, zoom) = Triple(picture.width, picture.height, picture.zoom)
    val top = maxOf(48f, 54 * zoom)
    // Three next to each other can need smaller letters, down to the usual size.
    val macroZoom = minOf(zoom, width / 210f)
    val below = 40 * macroZoom
    val hasRoom = macroZoom >= 0.95f && height >= top + below
    val fitsBeside = width >= 220 + 60 * zoom
    val hasBoth = hasRoom && height >= top + below + LEAST_BAR
    // When it's one or the other, the bar says more at a glance.
    val isBelow = hasBoth || (!(hasRoom && fitsBeside) && height >= top + LEAST_BAR)
    val hasMacros = hasBoth || (hasRoom && !isBelow)
    val isBeside = !isBelow && fitsBeside

    picture.color(R.id.ground, "setColorFilter") { it.ground }
    picture.color(R.id.add, "setColorFilter") { it.ink }
    picture.text(R.id.kcal, today.kcal, 32 * zoom) { it.ink }
    picture.text(R.id.kcal_text, today.text, 14 * zoom) { it.quiet }
    picture.show(R.id.kcal, true)
    picture.show(R.id.macros, hasMacros)
    today.macros.forEachIndexed { i, macro ->
      picture.color(keys[i], "setColorFilter") { it.macros[i] }
      picture.text(names[i], macro.name, 14 * macroZoom) { it.ink }
      picture.text(lefts[i], macro.left, 14 * macroZoom) { it.quiet }
    }

    picture.show(R.id.bar_below, isBelow)
    views.setViewVisibility(R.id.bar_beside, if (isBeside) View.VISIBLE else View.INVISIBLE)
    if (isBelow || isBeside) {
      val room = if (isBelow) width.toFloat() else width - 72 - 60 * zoom
      val pixels = picture.pixels(room).coerceIn(100, 1200)
      fun bar(which: Int): Bitmap = drawBar(data.bars[which], data.halfBar, pixels)
      val id = if (isBelow) R.id.bar_below else R.id.bar_beside
      picture.image(id, { bar(today.bar.light) }, { bar(today.bar.dark) })
    }
    return views
  }

  private companion object {
    /** The lowest that the bar still looks like one, with some room around it. */
    const val LEAST_BAR = 40
    val names = intArrayOf(R.id.macro_name_0, R.id.macro_name_1, R.id.macro_name_2)
    val lefts = intArrayOf(R.id.macro_left_0, R.id.macro_left_1, R.id.macro_left_2)
    val keys = intArrayOf(R.id.macro_key_0, R.id.macro_key_1, R.id.macro_key_2)
  }
}
