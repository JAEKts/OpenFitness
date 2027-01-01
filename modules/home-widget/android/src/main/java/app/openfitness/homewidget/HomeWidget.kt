package app.openfitness.homewidget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

private const val NEW_DAY = "app.openfitness.widget.NEW_DAY"
private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

/**
 * What the widgets on the home screen have in common. The app hands over what they show today and on the week after
 * it, all worked out, so they never look anything up. They're drawn anew when that changes, and after midnight.
 */
abstract class HomeWidget(private val key: String) : AppWidgetProvider() {
  /** Without anything saved, the app hasn't been opened since the widget was put there. */
  internal abstract fun draw(context: Context, size: Bundle, saved: String?): RemoteViews

  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      NEW_DAY, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> drawAll(context)
      else -> super.onReceive(context, intent)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = drawAll(context)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, size: Bundle) =
    manager.updateAppWidget(id, drawn(context, size))

  fun isUsed(context: Context): Boolean = ids(context).isNotEmpty()

  fun set(context: Context, data: String) {
    store(context).edit().putString(key, data).apply()
    drawAll(context)
  }

  private fun ids(context: Context) =
    AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, javaClass))
  private fun store(context: Context) = context.getSharedPreferences("home-widget", Context.MODE_PRIVATE)

  /** What was saved can be from another version of the app. When this one can't read it, it waits for the next time. */
  private fun drawn(context: Context, size: Bundle): RemoteViews =
    try {
      draw(context, size, store(context).getString(key, null))
    } catch (problem: Exception) {
      Log.e("HomeWidget", "Couldn't draw $key", problem)
      draw(context, size, null)
    }

  private fun drawAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val ids = ids(context)
    for (id in ids) manager.updateAppWidget(id, drawn(context, manager.getAppWidgetOptions(id)))
    if (ids.isNotEmpty()) drawAfterMidnight(context)
  }

  /** Then there's another day to show. This doesn't wake the phone, so it comes when you first look at it. */
  private fun drawAfterMidnight(context: Context) {
    val midnight = Calendar.getInstance()
    midnight.add(Calendar.DAY_OF_MONTH, 1)
    midnight.set(Calendar.HOUR_OF_DAY, 0)
    midnight.set(Calendar.MINUTE, 0)
    midnight.set(Calendar.SECOND, 1)
    val intent = Intent(context, javaClass).setAction(NEW_DAY)
    val wake = PendingIntent.getBroadcast(context, 0, intent, FLAGS)
    context.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, midnight.timeInMillis, wake)
  }
}

/** Something in light mode and in dark mode. */
internal class Looks<T>(val light: T, val dark: T)

internal fun <T> JSONObject.looks(name: String, read: (JSONObject, String) -> T): Looks<T> =
  getJSONObject(name).let { Looks(read(it, "light"), read(it, "dark")) }

/** The colors of the app that every widget uses. */
internal open class Colors(json: JSONObject) {
  val ground = Color.parseColor(json.getString("ground"))
  val ink = Color.parseColor(json.getString("ink"))
  val quiet = Color.parseColor(json.getString("quiet"))
}

/** The day it is now, such as "2026-12-31". */
internal fun dayNow(): String {
  val now = Calendar.getInstance()
  val month = now.get(Calendar.MONTH) + 1
  return String.format(Locale.ROOT, "%04d-%02d-%02d", now.get(Calendar.YEAR), month, now.get(Calendar.DAY_OF_MONTH))
}

/** One widget while it's filled in, for light and dark at once. Without colors, it only has room for a first message. */
internal class Picture<C : Colors>(
  private val context: Context,
  layout: Int,
  size: Bundle,
  private val colors: Looks<C>?,
) {
  val views = RemoteViews(context.packageName, layout)
  /** How big it is when the phone is held upright, in dp, without the empty room at its sides. */
  val width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) - SIDES
  val height = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) - ENDS
  /** How much larger than usual the phone's text is, as far as there's room for that. */
  val zoom = context.resources.configuration.fontScale.coerceAtMost(MOST_ZOOM)
  private val isNight = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
    Configuration.UI_MODE_NIGHT_YES

  fun pixels(dp: Float): Int = (dp * context.resources.displayMetrics.density).toInt()

  /** From Android 12 on, the home screen itself goes from one to the other along with the phone. */
  fun color(id: Int, method: String, of: (C) -> Int) {
    val (light, dark) = if (colors == null) INK to INK else of(colors.light) to of(colors.dark)
    if (Build.VERSION.SDK_INT >= ANDROID_12) views.setColorInt(id, method, light, dark)
    else views.setInt(id, method, if (isNight) dark else light)
  }

  /** In letters of this size, in dp. */
  fun text(id: Int, text: String, size: Float, of: (C) -> Int) {
    views.setTextViewText(id, text)
    views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, size)
    color(id, "setTextColor", of)
  }

  fun image(id: Int, light: () -> Bitmap, dark: () -> Bitmap) {
    if (Build.VERSION.SDK_INT >= ANDROID_12) {
      views.setIcon(id, "setImageIcon", Icon.createWithBitmap(light()), Icon.createWithBitmap(dark()))
    } else {
      views.setImageViewBitmap(id, if (isNight) dark() else light())
    }
  }

  fun show(id: Int, isShown: Boolean) = views.setViewVisibility(id, if (isShown) View.VISIBLE else View.GONE)

  /** A tap opens a page of the app, such as "add-food". */
  fun opens(id: Int, page: String) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("openfitness:///$page")).setPackage(context.packageName)
    views.setOnClickPendingIntent(id, PendingIntent.getActivity(context, page.hashCode(), intent, FLAGS))
  }

  private companion object {
    const val ANDROID_12 = Build.VERSION_CODES.S
    /** On white, for as long as the app hasn't said which colors to use. */
    const val INK = 0xFF1C1F22.toInt()
    /** Bigger letters than this don't leave room for anything else. */
    const val MOST_ZOOM = 1.4f
    /** The empty room on both sides together, and above and below, as in the layouts. */
    const val SIDES = 32
    const val ENDS = 24
  }
}
