package app.openfitness.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Called by Android when it's time, and when the phone has restarted or its clock was changed. */
class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = Reminders.ring(context)
}
