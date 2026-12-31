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
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.util.Calendar

/** Today on the home screen: what's left of the calories, protein, carbs and fat, with the bar from the app. */
class DayWidget : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      NEW_DAY, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> drawAll(context)
      else -> super.onReceive(context, intent)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = drawAll(context)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, size: Bundle) =
    manager.updateAppWidget(id, draw(context, size))

  companion object {
    private const val NEW_DAY = "app.openfitness.widget.NEW_DAY"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    private const val ANDROID_12 = Build.VERSION_CODES.S
    /** On white, for as long as the app hasn't said which colors to use. */
    private const val INK = 0xFF1C1F22.toInt()
    /** Bigger letters than this don't leave room for anything else. */
    private const val MOST_ZOOM = 1.4f
    /** The empty room on both sides together, and above and below, as in the layout. */
    private const val SIDES = 32
    private const val ENDS = 24
    /** The lowest that the bar still looks like one, with some room around it. */
    private const val LEAST_BAR = 40
    private val names = intArrayOf(R.id.macro_name_0, R.id.macro_name_1, R.id.macro_name_2)
    private val lefts = intArrayOf(R.id.macro_left_0, R.id.macro_left_1, R.id.macro_left_2)
    private val keys = intArrayOf(R.id.macro_key_0, R.id.macro_key_1, R.id.macro_key_2)

    private fun store(context: Context) = context.getSharedPreferences("home-widget", Context.MODE_PRIVATE)

    fun set(context: Context, data: String) {
      store(context).edit().putString("data", data).apply()
      drawAll(context)
    }

    private fun drawAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, DayWidget::class.java))
      for (id in ids) manager.updateAppWidget(id, draw(context, manager.getAppWidgetOptions(id)))
      if (ids.isNotEmpty()) drawAfterMidnight(context)
    }

    /** Then there's another day to show. This doesn't wake the phone, so it comes when you first look at it. */
    private fun drawAfterMidnight(context: Context) {
      val midnight = Calendar.getInstance()
      midnight.add(Calendar.DAY_OF_MONTH, 1)
      midnight.set(Calendar.HOUR_OF_DAY, 0)
      midnight.set(Calendar.MINUTE, 0)
      midnight.set(Calendar.SECOND, 1)
      val intent = Intent(context, DayWidget::class.java).setAction(NEW_DAY)
      val wake = PendingIntent.getBroadcast(context, 0, intent, FLAGS)
      context.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, midnight.timeInMillis, wake)
    }

    private fun draw(context: Context, size: Bundle): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.day_widget)
      views.setOnClickPendingIntent(R.id.widget, open(context, ""))
      views.setOnClickPendingIntent(R.id.add, open(context, "add-food"))
      val saved = store(context).getString("data", null)
      if (saved == null) {
        views.setTextViewText(R.id.kcal_text, context.getString(R.string.widget_first))
        views.setTextColor(R.id.kcal_text, INK)
        views.setInt(R.id.add, "setColorFilter", INK)
        for (id in intArrayOf(R.id.kcal, R.id.macros, R.id.bar_beside, R.id.bar_below)) {
          views.setViewVisibility(id, View.GONE)
        }
        return views
      }

      val data = WidgetData(JSONObject(saved))
      val today = data.today()
      val isNight = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
        Configuration.UI_MODE_NIGHT_YES
      /** From Android 12 on, the home screen itself goes from one to the other along with the phone. */
      fun color(id: Int, method: String, of: (WidgetData.Colors) -> Int) {
        val (light, dark) = of(data.colors.light) to of(data.colors.dark)
        if (Build.VERSION.SDK_INT >= ANDROID_12) views.setColorInt(id, method, light, dark)
        else views.setInt(id, method, if (isNight) dark else light)
      }
      fun text(id: Int, text: String, points: Float, zoom: Float, of: (WidgetData.Colors) -> Int) {
        views.setTextViewText(id, text)
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, points * zoom)
        color(id, "setTextColor", of)
      }

      // How big it is when the phone is held upright, in dp, and how much of that each part takes.
      val width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) - SIDES
      val height = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) - ENDS
      val zoom = context.resources.configuration.fontScale.coerceAtMost(MOST_ZOOM)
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

      color(R.id.ground, "setColorFilter") { it.ground }
      color(R.id.add, "setColorFilter") { it.ink }
      text(R.id.kcal, today.kcal, 32f, zoom) { it.ink }
      text(R.id.kcal_text, today.text, 14f, zoom) { it.quiet }
      views.setViewVisibility(R.id.kcal, View.VISIBLE)
      views.setViewVisibility(R.id.macros, if (hasMacros) View.VISIBLE else View.GONE)
      today.macros.forEachIndexed { i, macro ->
        color(keys[i], "setColorFilter") { it.macros[i] }
        text(names[i], macro.name, 14f, macroZoom) { it.ink }
        text(lefts[i], macro.left, 14f, macroZoom) { it.quiet }
      }

      views.setViewVisibility(R.id.bar_below, if (isBelow) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.bar_beside, if (isBeside) View.VISIBLE else View.INVISIBLE)
      if (isBelow || isBeside) {
        val room = if (isBelow) width.toFloat() else width - 72 - 60 * zoom
        val pixels = (room * context.resources.displayMetrics.density).toInt().coerceIn(100, 1200)
        fun bar(which: Int): Bitmap = drawBar(data.bars[which], data.halfBar, pixels)
        val id = if (isBelow) R.id.bar_below else R.id.bar_beside
        if (Build.VERSION.SDK_INT >= ANDROID_12) {
          val light = Icon.createWithBitmap(bar(today.bar.light))
          val dark = Icon.createWithBitmap(bar(today.bar.dark))
          views.setIcon(id, "setImageIcon", light, dark)
        } else {
          views.setImageViewBitmap(id, bar(if (isNight) today.bar.dark else today.bar.light))
        }
      }
      return views
    }

    private fun open(context: Context, page: String): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("openfitness:///$page")).setPackage(context.packageName)
      return PendingIntent.getActivity(context, page.hashCode(), intent, FLAGS)
    }
  }
}
