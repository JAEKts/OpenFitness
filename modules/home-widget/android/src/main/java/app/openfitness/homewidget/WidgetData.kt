package app.openfitness.homewidget

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

private fun <T> JSONArray.map(read: (JSONArray, Int) -> T): List<T> = List(length()) { read(this, it) }

/** What src/db/widget.ts has made of the app's data, all worked out: the widget only has to pick the day. */
internal class WidgetData(json: JSONObject) {
  /** In light mode and in dark mode. */
  class Pair<T>(val light: T, val dark: T)
  class Colors(json: JSONObject) {
    val ground = Color.parseColor(json.getString("ground"))
    val ink = Color.parseColor(json.getString("ink"))
    val quiet = Color.parseColor(json.getString("quiet"))
    val macros = json.getJSONArray("macros").map { list, i -> Color.parseColor(list.getString(i)) }
  }
  class Macro(json: JSONObject) {
    val name: String = json.getString("name")
    val left: String = json.getString("left")
  }
  class Day(json: JSONObject) {
    val day: String = json.getString("day")
    val kcal: String = json.getString("kcal")
    val text: String = json.getString("text")
    val macros = json.getJSONArray("macros").map { list, i -> Macro(list.getJSONObject(i)) }
    /** Which of the drawings it has. */
    val bar = json.getJSONObject("bar").let { Pair(it.getInt("light"), it.getInt("dark")) }
  }

  val colors = json.getJSONObject("colors").let { Pair(Colors(it.getJSONObject("light")), Colors(it.getJSONObject("dark"))) }
  /** From the middle of the bar to its tip, where the highest plate is a hundred. */
  val halfBar = json.getDouble("halfBar").toFloat()
  val bars = json.getJSONArray("bars").map { list, i -> list.getJSONArray(i).map { bar, k -> Shape(bar.getJSONObject(k)) } }
  /** Today and the week after it, as they were when the app was last open. */
  private val days = json.getJSONArray("days").map { list, i -> Day(list.getJSONObject(i)) }

  /** The day it is now. After more than a week without the app, one like it: nothing is logged on that either. */
  fun today(): Day {
    val now = Calendar.getInstance()
    val month = now.get(Calendar.MONTH) + 1
    val today =
      String.format(Locale.ROOT, "%04d-%02d-%02d", now.get(Calendar.YEAR), month, now.get(Calendar.DAY_OF_MONTH))
    return days.find { it.day == today } ?: days.last()
  }
}
