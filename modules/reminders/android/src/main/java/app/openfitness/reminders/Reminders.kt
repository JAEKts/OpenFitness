package app.openfitness.reminders

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/** One reminder, the way src/lib/reminders.ts makes it. */
private class Reminder(json: JSONObject) {
  val id: String = json.getString("id")
  val title: String = json.getString("title")
  val text: String = json.getString("text")
  /** The page it opens, such as "weigh-in". */
  val page: String = json.getString("page")
  /** Minutes since midnight. */
  val at: Int = json.getInt("at")
  /** One bit for every day of the week, the first for Sunday. */
  val weekdays: Int = json.getInt("weekdays")
  /** The day on which it needn't come anymore, such as "2026-12-31". */
  val doneOn: String? = if (json.isNull("doneOn")) null else json.getString("doneOn")
}

/**
 * Reminds you of what isn't logged yet. The app hands over the whole list whenever something in it changes, so this
 * never has to look in the database, and works with the app closed. There's one alarm at a time, for the next one.
 */
internal object Reminders {
  private const val CHANNEL = "reminders"
  private const val NOTE_ID = 3
  /** With the phone off at the time, one still comes this many milliseconds later, but no later than that. */
  private const val STILL_WORTH_IT = 3 * 3_600_000L

  fun set(context: Context, list: String) {
    // From now on, so that a new one doesn't come right away for a time that's over.
    store(context).edit().putString("list", list).putLong("rungAt", System.currentTimeMillis()).apply()
    val today = dayOf(Calendar.getInstance())
    val notifications = notifications(context)
    val reminders = read(context)
    for (reminder in reminders) if (reminder.doneOn == today) notifications.cancel(reminder.id, NOTE_ID)
    schedule(context, reminders)
  }

  /** Shows everything that was due since the last time, and sets the alarm for the next one. */
  fun ring(context: Context) {
    val reminders = read(context)
    val now = System.currentTimeMillis()
    val since = maxOf(store(context).getLong("rungAt", now), now - STILL_WORTH_IT)
    for (reminder in reminders) {
      val due = latest(reminder, now) ?: continue
      if (due > since) notifications(context).notify(reminder.id, NOTE_ID, note(context, reminder))
    }
    store(context).edit().putLong("rungAt", now).apply()
    schedule(context, reminders)
  }

  private fun read(context: Context): List<Reminder> {
    val list = JSONArray(store(context).getString("list", "[]"))
    return List(list.length()) { Reminder(list.getJSONObject(it)) }
  }

  private fun schedule(context: Context, reminders: List<Reminder>) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    val ring = PendingIntent.getBroadcast(context, 0, Intent(context, ReminderReceiver::class.java), FLAGS)
    alarms.cancel(ring)
    val now = System.currentTimeMillis()
    val next = reminders.mapNotNull { next(it, now) }.minOrNull() ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
      alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, ring)
    } else {
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, ring)
    }
  }

  /** The first time it's due after a moment. */
  private fun next(reminder: Reminder, after: Long): Long? =
    (0..7).firstNotNullOfOrNull { days -> dueOn(reminder, days)?.takeIf { it > after } }

  /** The last time it was due before a moment. */
  private fun latest(reminder: Reminder, before: Long): Long? =
    (0..1).firstNotNullOfOrNull { days -> dueOn(reminder, -days)?.takeIf { it <= before } }

  /** When it's due so many days from now, or null if it isn't on that day. */
  private fun dueOn(reminder: Reminder, days: Int): Long? {
    val time = Calendar.getInstance()
    time.add(Calendar.DAY_OF_MONTH, days)
    time.set(Calendar.HOUR_OF_DAY, reminder.at / 60)
    time.set(Calendar.MINUTE, reminder.at % 60)
    time.set(Calendar.SECOND, 0)
    time.set(Calendar.MILLISECOND, 0)
    val isOn = reminder.weekdays and (1 shl (time.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY)) != 0
    return if (isOn && reminder.doneOn != dayOf(time)) time.timeInMillis else null
  }

  private fun dayOf(time: Calendar): String {
    val month = time.get(Calendar.MONTH) + 1
    return String.format(Locale.ROOT, "%04d-%02d-%02d", time.get(Calendar.YEAR), month, time.get(Calendar.DAY_OF_MONTH))
  }

  private fun note(context: Context, reminder: Reminder): Notification {
    val note = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("openfitness:///${reminder.page}")).setPackage(context.packageName)
    return note
      .setSmallIcon(R.drawable.reminder)
      .setContentTitle(reminder.title)
      .setContentText(reminder.text)
      .setContentIntent(PendingIntent.getActivity(context, reminder.id.hashCode(), open, FLAGS))
      .setAutoCancel(true)
      .build()
  }

  private fun notifications(context: Context): NotificationManager {
    val manager = context.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT)
      )
    }
    return manager
  }

  private fun store(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

  private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
}
