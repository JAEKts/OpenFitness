package app.openfitness.sharedtext

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64

/**
 * Takes the text that another app shares, such as a link to a recipe, and opens the app with it. src/app/shared.tsx
 * sees what it is.
 */
class SharedTextActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    val text = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty().take(LONGEST)
    // As letters and digits only, since a line break doesn't make it through an address.
    val data = Base64.encodeToString(text.toByteArray(), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    val page = Uri.parse("openfitness:///shared?data=$data")
    startActivity(Intent(Intent.ACTION_VIEW, page).setPackage(packageName))
    finish()
  }

  private companion object {
    /** Plenty for a recipe or a week of workouts, and short enough for Android to hand over. */
    const val LONGEST = 50_000
  }
}
