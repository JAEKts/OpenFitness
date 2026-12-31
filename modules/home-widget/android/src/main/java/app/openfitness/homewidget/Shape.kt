package app.openfitness.homewidget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import org.json.JSONObject
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** One piece of a drawing, from src/lib/barbell-art.ts: a path that's filled with a color, or drawn with it. */
internal class Shape(json: JSONObject) {
  private val path = readPath(json.getString("d"))
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    if (json.has("fill")) {
      color = Color.parseColor(json.getString("fill"))
    } else {
      color = Color.parseColor(json.getString("stroke"))
      style = Paint.Style.STROKE
      strokeWidth = json.getDouble("width").toFloat()
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    }
  }

  fun draw(canvas: Canvas) = canvas.drawPath(path, paint)
}

/** Draws a barbell as wide as this many pixels. The shapes are one half of it, and the other one is its mirror image. */
internal fun drawBar(shapes: List<Shape>, half: Float, width: Int): Bitmap {
  val scale = width / (2 * half)
  val bitmap = Bitmap.createBitmap(width, (100 * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  canvas.scale(scale, scale)
  canvas.translate(half, 0f)
  for (shape in shapes) shape.draw(canvas)
  canvas.scale(-1f, 1f)
  for (shape in shapes) shape.draw(canvas)
  return bitmap
}

/** Reads an SVG path, as far as the ones in this app go: lines, and arcs of a circle that turn right. */
internal fun readPath(text: String): Path {
  val path = Path()
  var x = 0f
  var y = 0f
  for (step in Regex("([MLlHhVvAZ])([^MLlHhVvAZ]*)").findAll(text)) {
    val (kind, rest) = step.destructured
    val n = rest.trim().split(' ').filter { it.isNotEmpty() }.map { it.toFloat() }
    val (fromX, fromY) = x to y
    when (kind) {
      "M", "L" -> { x = n[0]; y = n[1] }
      "l" -> { x += n[0]; y += n[1] }
      "H" -> x = n[0]
      "h" -> x += n[0]
      "V" -> y = n[0]
      "v" -> y += n[0]
      "A" -> { x = n[5]; y = n[6] }
    }
    when (kind) {
      "M" -> path.moveTo(x, y)
      "Z" -> path.close()
      "A" -> path.turnTo(fromX, fromY, x, y, n[0])
      else -> path.lineTo(x, y)
    }
  }
  return path
}

/** The short way around a circle of this radius, clockwise. */
private fun Path.turnTo(fromX: Float, fromY: Float, x: Float, y: Float, radius: Float) {
  val halfX = (fromX - x) / 2
  val halfY = (fromY - y) / 2
  val half = hypot(halfX, halfY)
  if (half < 0.001f) return lineTo(x, y)
  // The middle of the circle is this far to the side of the middle between both points.
  val aside = sqrt((radius * radius - half * half).coerceAtLeast(0f)) / half
  val middleX = (fromX + x) / 2 + aside * halfY
  val middleY = (fromY + y) / 2 - aside * halfX
  val r = maxOf(radius, half)
  val start = Math.toDegrees(atan2(fromY - middleY, fromX - middleX).toDouble()).toFloat()
  val end = Math.toDegrees(atan2(y - middleY, x - middleX).toDouble()).toFloat()
  arcTo(middleX - r, middleY - r, middleX + r, middleY + r, start, (end - start + 360) % 360, false)
}
