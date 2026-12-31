package app.openfitness.healthconnect

import android.content.Context
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Health Connect is where the health apps on a phone share what someone allows. It's a part of Android itself since
 * version 14, so this needs no library and nothing from Google. index.ts says what each call does.
 */
class HealthConnectModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("The app is closing.")

  // Kept apart, because phones with an older Android don't have any of the classes that it uses.
  private val store by lazy {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) HealthStore.open(context) else null
  }

  private fun withStore(promise: Promise, task: (HealthStore) -> Unit) {
    val there = store ?: return promise.reject(CodedException("This phone has no Health Connect."))
    task(there)
  }

  override fun definition() = ModuleDefinition {
    Name("HealthConnect")

    Function("isAvailable") { store != null }

    AsyncFunction("save") { entries: List<HealthEntry>, promise: Promise ->
      withStore(promise) { it.save(entries, promise) }
    }

    AsyncFunction("remove") { kind: String, ids: List<String>, promise: Promise ->
      withStore(promise) { it.remove(kind, ids, promise) }
    }

    AsyncFunction("clear") { kind: String, promise: Promise ->
      withStore(promise) { it.clear(kind, promise) }
    }

    AsyncFunction("read") { kind: String, since: Double, promise: Promise ->
      withStore(promise) { it.read(kind, since.toLong(), promise) }
    }

    Function("openSettings") { store?.openSettings() }
  }
}
