package app.openfitness.barcodecamera

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the TypeScript side can use. See index.ts. */
class BarcodeCameraModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BarcodeCamera")

    View(BarcodeCameraView::class) {
      Events("onReady", "onScan", "onProblem")

      Prop("torch") { view: BarcodeCameraView, on: Boolean ->
        view.torch = on
      }
      Prop("paused") { view: BarcodeCameraView, paused: Boolean ->
        view.paused = paused
      }
      OnViewDestroys { view: BarcodeCameraView ->
        view.close()
      }
    }
  }
}
