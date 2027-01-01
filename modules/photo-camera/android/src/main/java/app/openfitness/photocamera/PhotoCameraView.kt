package app.openfitness.photocamera

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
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
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File

/** Shows what a camera sees, and takes a picture of it when it's asked to. */
@SuppressLint("ViewConstructor") // only the module makes one
class PhotoCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // React Native lays out its own views, but not one that a native view adds to itself.
  override val shouldUseAndroidLayout = true

  private val onReady by EventDispatcher<Map<String, Any>>()
  private val onProblem by EventDispatcher<Map<String, Any>>()

  private val picture = PreviewView(context).apply {
    // The other way of drawing it can't be rounded, faded or covered by other views.
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private var cameras: ProcessCameraProvider? = null
  private var uses = emptyArray<UseCase>()
  private var capture: ImageCapture? = null

  /** "front" is the one on the side of the screen. */
  var facing = "front"
    set(next) {
      if (next == field) return
      field = next
      cameras?.let(::open)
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
            tell(error)
          }
        }
      },
      ContextCompat.getMainExecutor(context),
    )
  }

  override fun onDetachedFromWindow() {
    close()
    super.onDetachedFromWindow()
  }

  private fun open(cameras: ProcessCameraProvider) {
    close()
    this.cameras = cameras
    try {
      val hasFront = cameras.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA)
      val hasBack = cameras.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)
      val useFront = hasFront && (facing == "front" || !hasBack)

      // The same shape for both, so what you see is what you get. It's made smaller afterwards, so more than
      // three million dots would only take time.
      val shape = AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY
      val preview = Preview.Builder()
        .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(shape).build())
        .build()
        .apply { surfaceProvider = picture.surfaceProvider }
      val capture = ImageCapture.Builder()
        .setResolutionSelector(
          ResolutionSelector.Builder()
            .setAspectRatioStrategy(shape)
            .setResolutionStrategy(
              ResolutionStrategy(
                Size(2048, 1536),
                ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER,
              )
            )
            .build()
        )
        .build()

      uses = arrayOf(preview, capture)
      cameras.bindToLifecycle(
        appContext.currentActivity as LifecycleOwner, // closes the camera while the app is away
        if (useFront) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA,
        *uses,
      )
      this.capture = capture
      onReady(mapOf("facing" to (if (useFront) "front" else "back"), "canTurn" to (hasFront && hasBack)))
    } catch (error: Exception) {
      tell(error)
    }
  }

  private fun tell(error: Exception) {
    onProblem(mapOf("message" to (error.cause?.message ?: error.message ?: "unknown")))
  }

  /** Takes a picture, and hands over the address of the file it's in. Whoever asked for it deletes that. */
  fun take(promise: Promise) {
    val capture = capture ?: return promise.reject(CodedException("The camera isn't on."))
    picture.display?.let { capture.targetRotation = it.rotation } // the phone can have turned since it was opened
    val file = File.createTempFile("photo-", ".jpg", context.cacheDir)
    capture.takePicture(
      ImageCapture.OutputFileOptions.Builder(file).build(),
      ContextCompat.getMainExecutor(context),
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(saved: ImageCapture.OutputFileResults) {
          promise.resolve(Uri.fromFile(file).toString())
        }

        override fun onError(error: ImageCaptureException) {
          file.delete()
          promise.reject(CodedException(error.message, error))
        }
      },
    )
  }

  fun close() {
    cameras?.unbind(*uses)
    uses = emptyArray()
    capture = null
  }
}
