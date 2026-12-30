import AVFoundation
import ExpoModulesCore

/// Shows what the back camera sees, and looks for the barcode of a food in it. iOS does the reading, on
/// the phone. No picture is kept.
final class BarcodeCameraView: ExpoView, AVCaptureMetadataOutputObjectsDelegate {
  let onReady = EventDispatcher()
  let onScan = EventDispatcher()
  let onProblem = EventDispatcher()

  private let session = AVCaptureSession()
  private let picture = AVCaptureVideoPreviewLayer()
  /// Opening a camera takes a moment, so that doesn't happen where the screen is drawn.
  private let worker = DispatchQueue(label: "app.openfitness.camera")
  /// Only used by the worker.
  private var camera: AVCaptureDevice?
  private var last: String?

  var isPaused = false {
    didSet { last = nil }
  }
  var torch = false {
    didSet { light() }
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    picture.session = session
    picture.videoGravity = .resizeAspectFill
    layer.addSublayer(picture)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    picture.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil { open() } else { close() }
  }

  private func open() {
    worker.async { [self] in
      do {
        if camera == nil { camera = try connect() }
        session.startRunning()
        let hasTorch = camera?.hasTorch ?? false
        DispatchQueue.main.async { [self] in
          light() // it goes out whenever the camera stops
          onReady(["hasTorch": hasTorch])
        }
      } catch {
        let message = error.localizedDescription
        DispatchQueue.main.async { [self] in onProblem(["message": message]) }
      }
    }
  }

  private func close() {
    worker.async { [session] in session.stopRunning() }
  }

  private func connect() throws -> AVCaptureDevice {
    guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) else {
      throw CameraProblem.missing
    }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    // A lot of detail, since the lines of a small barcode are thin.
    session.sessionPreset = session.canSetSessionPreset(.hd1920x1080) ? .hd1920x1080 : .high

    let input = try AVCaptureDeviceInput(device: camera)
    let output = AVCaptureMetadataOutput()
    guard session.canAddInput(input), session.canAddOutput(output) else { throw CameraProblem.busy }
    session.addInput(input)
    session.addOutput(output)
    output.setMetadataObjectsDelegate(self, queue: .main)
    // The US ones with 12 digits count as EAN-13 here, with a zero in front.
    let onFood: [AVMetadataObject.ObjectType] = [.ean13, .ean8, .upce]
    output.metadataObjectTypes = onFood.filter { output.availableMetadataObjectTypes.contains($0) }

    try camera.lockForConfiguration()
    defer { camera.unlockForConfiguration() }
    if camera.isAutoFocusRangeRestrictionSupported { camera.autoFocusRangeRestriction = .near }
    camera.videoZoomFactor = zoom(for: camera)
    return camera
  }

  /// Most main cameras can't focus closer than a hand's width. Zoomed in, a barcode is big enough from
  /// there. This zooms until 6 cm fill the short side of the picture, twice the width of a small one.
  private func zoom(for camera: AVCaptureDevice) -> CGFloat {
    let closest = Double(camera.minimumFocusDistance) // in millimeters, or -1 if iOS doesn't know
    let angle = Double(camera.activeFormat.videoFieldOfView) * .pi / 180 // along the long side
    guard closest > 0, angle > 0 else { return min(2, camera.maxAvailableVideoZoomFactor) }
    let distance = 60.0 * 16 / 9 / 2 / tan(angle / 2)
    return min(CGFloat(min(3, max(1, closest / distance))), camera.maxAvailableVideoZoomFactor)
  }

  private func light() {
    worker.async { [self, torch] in
      guard let camera, camera.hasTorch, (try? camera.lockForConfiguration()) != nil else { return }
      camera.torchMode = torch ? .on : .off
      camera.unlockForConfiguration()
    }
  }

  func metadataOutput(
    _ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection
  ) {
    guard !isPaused else { return }
    let codes = objects.compactMap { ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }
    guard let text = codes.first else { return }
    // A misread is rarely the same twice.
    if text == last { onScan(["text": text]) }
    last = text
  }
}

private enum CameraProblem: LocalizedError {
  case missing, busy

  var errorDescription: String? {
    switch self {
    case .missing: "This device has no camera on the back."
    case .busy: "Another app may be using the camera."
    }
  }
}
