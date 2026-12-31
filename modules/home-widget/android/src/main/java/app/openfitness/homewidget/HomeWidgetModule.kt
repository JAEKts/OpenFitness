package app.openfitness.homewidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Hands the app's numbers over to the widget on the home screen. index.ts says what each call does. */
class HomeWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("The app is closing.")
  private val manager: AppWidgetManager
    get() = AppWidgetManager.getInstance(context)
  private val widget: ComponentName
    get() = ComponentName(context, DayWidget::class.java)

  override fun definition() = ModuleDefinition {
    Name("HomeWidget")

    Function("isUsed") { manager.getAppWidgetIds(widget).isNotEmpty() }

    Function("set") { data: String -> DayWidget.set(context, data) }

    Function("canPin") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported
    }

    Function("pin") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) manager.requestPinAppWidget(widget, null, null)
    }
  }
}
