package app.openfitness.reminders

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RemindersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Reminders")

    Function("set") { list: String ->
      Reminders.set(appContext.reactContext ?: throw CodedException("The app is closing."), list)
    }
  }
}
