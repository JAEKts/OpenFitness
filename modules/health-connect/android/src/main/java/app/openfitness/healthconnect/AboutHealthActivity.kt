package app.openfitness.healthconnect

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Opens the app's own page about Health Connect, which says what goes in there and what comes out. */
class AboutHealthActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("openfitness:///settings/health")).setPackage(packageName))
    finish()
  }
}
