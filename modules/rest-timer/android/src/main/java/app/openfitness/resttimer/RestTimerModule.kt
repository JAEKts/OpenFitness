package app.openfitness.resttimer

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the TypeScript side can call. See index.ts. */
class RestTimerModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "The app is closing" }

  override fun definition() = ModuleDefinition {
    Name("RestTimer")
    Events("onChange")

    Function("start") { seconds: Int, title: String, text: String, buzz: Boolean, sound: Boolean ->
      RestTimer.inFront = true
      RestTimer.start(context, seconds, title, text, buzz, sound)
    }
    Function("add") { seconds: Int ->
      RestTimer.add(context, seconds)
    }
    Function("stop") {
      RestTimer.stop(context)
    }
    Function("current") {
      return@Function RestTimer.current(context)?.let {
        mapOf(
          "startedAt" to it.startedAt.toDouble(),
          "endsAt" to it.endsAt.toDouble(),
          "title" to it.title,
          "text" to it.text,
        )
      }
    }

    OnCreate {
      RestTimer.onChange = { sendEvent("onChange") }
    }
    OnDestroy {
      RestTimer.onChange = null
    }
    OnActivityEntersForeground {
      RestTimer.inFront = true
    }
    OnActivityEntersBackground {
      RestTimer.inFront = false
    }
  }
}
