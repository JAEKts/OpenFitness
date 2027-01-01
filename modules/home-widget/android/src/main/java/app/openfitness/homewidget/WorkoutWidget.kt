package app.openfitness.homewidget

import android.content.Context
import android.graphics.Typeface
import android.os.Bundle
import android.text.StaticLayout
import android.text.TextPaint
import android.widget.RemoteViews
import org.json.JSONObject

/** The next workout on the home screen, with the exercise it starts with, and the week for who plans it. */
class WorkoutWidget : HomeWidget("workout") {
  override fun draw(context: Context, size: Bundle, saved: String?): RemoteViews {
    val data = saved?.let { WorkoutData(JSONObject(it)) }
    val picture = Picture(context, R.layout.workout_widget, size, data?.colors)
    val (width, height, zoom) = Triple(picture.width.toFloat(), picture.height.toFloat(), picture.zoom)
    if (data == null) {
      picture.opens(R.id.widget, "")
      picture.text(R.id.workout_text, context.getString(R.string.widget_first), 14 * zoom) { it.quiet }
      for (id in intArrayOf(R.id.workout_name, R.id.workout_figure, R.id.week)) picture.show(id, false)
      return picture.views
    }

    val today = data.today()
    picture.opens(R.id.widget, today.page)
    picture.color(R.id.ground, "setColorFilter") { it.ground }

    // How much of the room each part takes, in dp.
    val letterZoom = zoom.coerceAtMost(1.2f)
    val below = GAP + 22 * letterZoom + width * MARKS_HIGH / MARKS_WIDE
    val week = today.week?.takeIf { width >= 200 && height >= 52 * zoom + below }
    val room = height - if (week == null) 0f else below

    val figure = today.figure?.let { data.figures[it] }
    val scale = figure?.let { minOf(room / it.height, width * 0.42f / it.width) } ?: 0f
    val hasFigure = figure != null && room >= 44 && width >= 180
    picture.show(R.id.workout_figure, hasFigure)
    if (figure != null && hasFigure) {
      fun of(fills: List<Int>) = { drawFigure(figure, fills, picture.pixels(scale * 1000) / 1000f) }
      picture.image(R.id.workout_figure, of(figure.fills.light), of(figure.fills.dark))
    }

    val beside = width - if (figure != null && hasFigure) figure.width * scale + GAP else 0f
    // When it's very low, there's only room for the name.
    val hasText = today.text.isNotEmpty() && room >= 46 * zoom
    val forName = room - if (hasText) 19 * zoom else 0f
    fun sizeOf(name: String, least: Float, lines: Int) = largest(name, BLACK, 24 * zoom, least, lines, beside, forName)
    picture.show(R.id.workout_text, hasText)
    val small = largest(today.text, "sans-serif", 14 * zoom, 10f, 1, beside, room) ?: 10f
    picture.text(R.id.workout_text, today.text, small) { it.quiet }
    picture.show(R.id.workout_name, true)
    val size = sizeOf(today.name, 18 * zoom, 1) ?: sizeOf(today.name, 12f, 2) ?: 12f
    picture.text(R.id.workout_name, today.name, size) { it.ink }

    picture.show(R.id.week, week != null)
    if (week != null) {
      letters.forEachIndexed { i, id ->
        picture.text(id, week.letters[i], 14 * letterZoom) { if (i == week.today) it.ink else it.quiet }
      }
      val pixels = picture.pixels(width).coerceAtLeast(1)
      fun of(shapes: List<Shape>) = { drawShapes(shapes, MARKS_WIDE, MARKS_HIGH, pixels) }
      picture.image(R.id.marks, of(week.marks.light), of(week.marks.dark))
      picture.views.setContentDescription(R.id.marks, week.spoken)
    }
    return picture.views
  }

  /** The largest letters that a text fits in with, without breaking a word. Null when even the least are too big. */
  private fun largest(
    text: String,
    font: String,
    most: Float,
    least: Float,
    lines: Int,
    width: Float,
    height: Float,
  ): Float? {
    val paint = TextPaint().apply { typeface = Typeface.create(font, Typeface.NORMAL) }
    // Measured ten times as big, because a line can only be a whole number wide.
    val room = ((width - 1) * 10).toInt().coerceAtLeast(1)
    return generateSequence(most) { it - 0.5f }.takeWhile { it >= least }.find { size ->
      paint.textSize = size * 10
      val rows = StaticLayout.Builder.obtain(text, 0, text.length, paint, room).build().lineCount
      rows <= lines && rows * size * 1.2f <= height && text.split(' ').all { paint.measureText(it) <= room }
    }
  }

  private companion object {
    const val GAP = 8f
    const val BLACK = "sans-serif-black"
    /** The seven marks, in the measures of src/lib/week-marks.ts. */
    const val MARKS_WIDE = 308f
    const val MARKS_HIGH = 28f
    val letters = intArrayOf(R.id.day_0, R.id.day_1, R.id.day_2, R.id.day_3, R.id.day_4, R.id.day_5, R.id.day_6)
  }
}
