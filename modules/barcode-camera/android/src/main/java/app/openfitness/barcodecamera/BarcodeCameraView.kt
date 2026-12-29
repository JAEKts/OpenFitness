package app.openfitness.barcodecamera

import android.annotation.SuppressLint
import android.content.Context
import android.util.Size
import androidx.camera.core.AspectRatio
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCase
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import zxingcpp.BarcodeReader

/**
 * Shows what the back camera sees, and looks for the barcode of a food in it. All of it happens on the
 * phone, without Google Play. The pictures are thrown away as soon as they've been looked at.
 */
@SuppressLint("ViewConstructor") // only the module makes one
class BarcodeCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // React Native lays out its own views, but not one that a native view adds to itself.
  override val shouldUseAndroidLayout = true

  private val onReady by EventDispatcher<Map<String, Any>>()
  private val onScan by EventDispatcher<Map<String, Any>>()
  private val onProblem by EventDispatcher<Map<String, Any>>()

  private val picture = PreviewView(context).apply {
    // The other way of drawing it can't be rounded, faded or covered by other views.
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val reader = BarcodeReader(
    BarcodeReader.Options(
      formats = setOf(
        BarcodeReader.Format.EAN_13,
        BarcodeReader.Format.EAN_8,
        BarcodeReader.Format.UPC_A,
        BarcodeReader.Format.UPC_E,
      ),
      tryHarder = true,
      tryRotate = true, // the barcode can be on its side
      maxNumberOfSymbols = 1,
    )
  )
  private val worker = Executors.newSingleThreadExecutor()

  private var cameras: ProcessCameraProvider? = null
  private var uses = emptyArray<UseCase>()
  private var camera: Camera? = null
  private var last: String? = null

  @Volatile
  var paused = false

  var torch = false
    set(on) {
      field = on
      camera?.cameraControl?.enableTorch(on)
    }

  init {
    addView(picture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    val coming = ProcessCameraProvider.getInstance(context)
    coming.addListener(
      {
        // Someone can leave the page before the camera is ready.
        if (isAttachedToWindow) {
          try {
            open(coming.get())
          } catch (error: Exception) {
            onProblem(mapOf("message" to (error.cause?.message ?: error.message ?: "unknown")))
          }
        }
      },
      ContextCompat.getMainExecutor(context),
    )
  }

  override fun onDetachedFromWindow() {
    stop()
    super.onDetachedFromWindow()
  }

  private fun open(cameras: ProcessCameraProvider) {
    val owner = appContext.currentActivity as LifecycleOwner // closes the camera while the app is away
    stop()

    // The same shape for both, so what you see is what gets read. And a lot of detail, since the lines of a
    // small barcode are thin.
    val shape = ResolutionSelector.Builder()
      .setAspectRatioStrategy(
        AspectRatioStrategy(AspectRatio.RATIO_16_9, AspectRatioStrategy.FALLBACK_RULE_AUTO)
      )
      .setResolutionStrategy(
        ResolutionStrategy(
          Size(1920, 1080),
          ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER,
        )
      )
      .build()
    val preview = Preview.Builder().setResolutionSelector(shape).build()
      .apply { surfaceProvider = picture.surfaceProvider }
    val frames = ImageAnalysis.Builder()
      .setResolutionSelector(shape)
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
      .apply { setAnalyzer(worker, ::look) }

    uses = arrayOf(preview, frames)
    this.cameras = cameras
    val opened = cameras.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, *uses)
    camera = opened
    // Most main cameras can't focus closer than a hand's width. Zoomed in, a barcode is big enough from there.
    val most = opened.cameraInfo.zoomState.value?.maxZoomRatio ?: 1f
    opened.cameraControl.setZoomRatio(minOf(2f, most))
    if (torch) opened.cameraControl.enableTorch(true)
    onReady(mapOf("hasTorch" to opened.cameraInfo.hasFlashUnit()))
  }

  private fun stop() {
    cameras?.unbind(*uses)
    uses = emptyArray()
    camera = null
  }

  /** The view won't be used again. */
  fun close() {
    stop()
    worker.shutdown()
  }

  /** Runs for every picture, on its own thread. */
  private fun look(image: ImageProxy) {
    val text = image.use {
      try {
        if (paused) null else reader.read(it).firstOrNull()?.text
      } catch (_: Exception) {
        null // the next picture is only a moment away
      }
    } ?: return
    // A misread is rarely the same twice.
    val isSure = text == last
    last = text
    if (isSure) post { if (!paused) onScan(mapOf("text" to text)) }
  }
}
