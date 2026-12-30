import AVFoundation
import ExpoModulesCore

/// What the TypeScript side can use. See index.ts.
public final class BarcodeCameraModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BarcodeCamera")

    /// Whether the app may use the camera. Null until someone has been asked.
    Function("isAllowed") { () -> Bool? in
      switch AVCaptureDevice.authorizationStatus(for: .video) {
      case .authorized: true
      case .notDetermined: nil
      default: false
      }
    }
    AsyncFunction("ask") { () async -> Bool in
      await AVCaptureDevice.requestAccess(for: .video)
    }

    View(BarcodeCameraView.self) {
      Events("onReady", "onScan", "onProblem")

      Prop("torch") { (view, isOn: Bool) in
        view.torch = isOn
      }
      Prop("paused") { (view, isPaused: Bool) in
        view.isPaused = isPaused
      }
    }
  }
}
