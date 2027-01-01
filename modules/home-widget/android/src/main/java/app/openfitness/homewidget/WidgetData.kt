package app.openfitness.homewidget

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

internal fun <T> JSONArray.map(read: (JSONArray, Int) -> T): List<T> = List(length()) { read(this, it) }

/** What src/db/widget.ts has made of the app's data, all worked out: the widget only has to pick the day. */
internal class WidgetData(json: JSONObject) {
  class DayColors(json: JSONObject) : Colors(json) {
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
    val bar = json.looks("bar", JSONObject::getInt)
  }

  val colors = json.looks("colors") { both, look -> DayColors(both.getJSONObject(look)) }
  /** From the middle of the bar to its tip, where the highest plate is a hundred. */
  val halfBar = json.getDouble("halfBar").toFloat()
  val bars = json.getJSONArray("bars").map { list, i -> list.getJSONArray(i).map { bar, k -> Shape(bar.getJSONObject(k)) } }
  /** Today and the week after it, as they were when the app was last open. */
  private val days = json.getJSONArray("days").map { list, i -> Day(list.getJSONObject(i)) }

  /** The day it is now. After more than a week without the app, one like it: nothing is logged on that either. */
  fun today(): Day = dayNow().let { now -> days.find { it.day == now } ?: days.last() }
}

/** What src/db/workout-widget.ts has made of it. */
internal class WorkoutData(json: JSONObject) {
  /** An exercise: a path for each of its colors, and the part of the grid that they take up. */
  class Figure(json: JSONObject) {
    private val box = json.getJSONArray("box").map { list, i -> list.getDouble(i).toFloat() }
    val left = box[0]
    val top = box[1]
    val width = box[2]
    val height = box[3]
    /** Only the one that gets drawn is worth reading. */
    val paths by lazy { json.getJSONArray("paths").map { list, i -> readPath(list.getString(i)) } }
    val fills = json.looks("fills") { both, look ->
      both.getJSONArray(look).map { list, i -> Color.parseColor(list.getString(i)) }
    }
  }
  /** The seven days of a training week. */
  class Week(json: JSONObject) {
    val letters = json.getJSONArray("letters").map { list, i -> list.getString(i) }
    val today: Int = json.getInt("today")
    val marks = json.looks("marks") { both, look ->
      both.getJSONArray(look).map { list, i -> Shape(list.getJSONObject(i)) }
    }
    val spoken: String = json.getString("spoken")
  }
  class Day(json: JSONObject) {
    val day: String = json.getString("day")
    /** What stands above the name. It can be empty. */
    val text: String = json.getString("text")
    val name: String = json.getString("name")
    val figure: Int? = if (json.isNull("figure")) null else json.getInt("figure")
    val page: String = json.getString("page")
    val week: Week? = if (json.isNull("week")) null else Week(json.getJSONObject("week"))
  }

  val colors = json.looks("colors") { both, look -> Colors(both.getJSONObject(look)) }
  val figures = json.getJSONArray("figures").map { list, i -> Figure(list.getJSONObject(i)) }
  private val days = json.getJSONArray("days").map { list, i -> Day(list.getJSONObject(i)) }

  fun today(): Day = dayNow().let { now -> days.find { it.day == now } ?: days.last() }
}
