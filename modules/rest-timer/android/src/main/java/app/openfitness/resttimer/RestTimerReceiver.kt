package app.openfitness.resttimer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Called by Android at the end of a rest, and by the buttons on the notification. */
class RestTimerReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      RestTimer.ADD -> RestTimer.add(context, 30)
      RestTimer.SKIP -> RestTimer.stop(context)
      RestTimer.OVER -> RestTimer.over(context)
    }
    RestTimer.onChange?.invoke()
  }
}
