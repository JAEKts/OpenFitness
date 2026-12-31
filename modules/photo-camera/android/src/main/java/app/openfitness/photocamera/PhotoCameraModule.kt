package app.openfitness.photocamera

import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import androidx.annotation.RequiresApi
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** What the TypeScript side can use. See index.ts, which leaves it alone on phones before Android 9. */
@RequiresApi(Build.VERSION_CODES.P)
class PhotoCameraModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PhotoCamera")

    AsyncFunction("shrink") { uri: String, longest: Int ->
      shrink(Uri.parse(uri), longest)
    }

    View(PhotoCameraView::class) {
      Events("onReady", "onProblem")

      Prop("facing") { view: PhotoCameraView, facing: String ->
        view.facing = facing
      }
      AsyncFunction("take") { view: PhotoCameraView, promise: Promise ->
        view.take(promise)
      }
      OnViewDestroys { view: PhotoCameraView ->
        view.close()
      }
    }
  }

  /** The picture as a JPEG: upright, at most this many dots long, and without the place and time it was taken. */
  private fun shrink(uri: Uri, longest: Int): ByteArray {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val source = ImageDecoder.createSource(context.contentResolver, uri)
    val picture = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
      decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      val scale = longest.toDouble() / max(info.size.width, info.size.height)
      if (scale < 1) {
        decoder.setTargetSize(
          max(1, (info.size.width * scale).roundToInt()),
          max(1, (info.size.height * scale).roundToInt()),
        )
      }
    }
    val bytes = ByteArrayOutputStream()
    picture.compress(Bitmap.CompressFormat.JPEG, 82, bytes)
    picture.recycle()
    return bytes.toByteArray()
  }
}
