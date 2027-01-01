package app.openfitness.homewidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Hands the app's data over to the widgets on the home screen. index.ts says what each call does. */
class HomeWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("The app is closing.")
  private val manager: AppWidgetManager
    get() = AppWidgetManager.getInstance(context)
  private val widgets = mapOf("day" to DayWidget(), "workout" to WorkoutWidget())

  override fun definition() = ModuleDefinition {
    Name("HomeWidget")

    Function("isUsed") { which: String -> widgets.getValue(which).isUsed(context) }

    Function("set") { which: String, data: String -> widgets.getValue(which).set(context, data) }

    Function("canPin") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported
    }

    Function("pin") { which: String ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.requestPinAppWidget(ComponentName(context, widgets.getValue(which).javaClass), null, null)
      }
    }
  }
}
