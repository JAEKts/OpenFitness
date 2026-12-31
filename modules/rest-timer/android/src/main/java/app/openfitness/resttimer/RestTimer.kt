package app.openfitness.resttimer

import android.annotation.TargetApi
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import java.time.Instant

/** A rest that's running, in milliseconds since 1970. `title` is the set that comes after it, `text` its exercise. */
internal data class Rest(val startedAt: Long, val endsAt: Long, val title: String, val text: String)

/**
 * The rest between two sets. Android draws the time left and wakes this code at the end, so it works
 * with the phone locked and the app closed, and uses no battery in between.
 */
internal object RestTimer {
  const val ADD = "app.openfitness.rest.ADD"
  const val SKIP = "app.openfitness.rest.SKIP"
  const val OVER = "app.openfitness.rest.OVER"

  private const val RUNNING_CHANNEL = "rest"
  private const val OVER_CHANNEL = "rest-over"
  private const val RUNNING_ID = 1
  private const val OVER_ID = 2
  private const val ANDROID_17 = 37

  /** Whether the app is on the screen. It shows the end of a rest itself, so a notification would be one too many. */
  @Volatile
  var inFront = false

  /** Android stops a sound that nothing holds on to. */
  private var playing: Ringtone? = null

  /** Tells the app about a button pressed on the notification. */
  @Volatile
  var onChange: (() -> Unit)? = null

  /** `buzz` and `sound` say how it ends. */
  fun start(context: Context, seconds: Int, title: String, text: String, buzz: Boolean, sound: Boolean) {
    store(context).edit().putBoolean("buzz", buzz).putBoolean("sound", sound).apply()
    val now = System.currentTimeMillis()
    run(context, Rest(now, now + seconds * 1000L, title, text))
  }

  fun add(context: Context, seconds: Int) {
    val rest = current(context) ?: return
    run(context, rest.copy(endsAt = rest.endsAt + seconds * 1000L))
  }

  fun stop(context: Context) {
    store(context).edit().clear().apply()
    alarms(context).cancel(broadcast(context, OVER))
    notifications(context).cancel(RUNNING_ID)
    notifications(context).cancel(OVER_ID)
  }

  fun current(context: Context): Rest? {
    val saved = store(context)
    val rest = Rest(
      saved.getLong("startedAt", 0),
      saved.getLong("endsAt", 0),
      saved.getString("title", null) ?: return null,
      saved.getString("text", "").orEmpty(),
    )
    return rest.takeIf { it.endsAt > System.currentTimeMillis() }
  }

  /** The end of the rest. Vibrates and sounds whether or not the app is open. */
  fun over(context: Context) {
    val saved = store(context)
    val title = saved.getString("title", null) ?: return // skipped just before
    val text = saved.getString("text", "").orEmpty()
    val buzz = saved.getBoolean("buzz", true)
    val sound = saved.getBoolean("sound", false)
    stop(context)
    if (buzz) vibrate(context)
    if (sound) play(context)
    if (!inFront) notifications(context).notify(OVER_ID, overNote(context, title, text))
  }

  private fun run(context: Context, rest: Rest) {
    store(context).edit()
      .putLong("startedAt", rest.startedAt)
      .putLong("endsAt", rest.endsAt)
      .putString("title", rest.title)
      .putString("text", rest.text)
      .apply()

    val at = SystemClock.elapsedRealtime() + rest.endsAt - System.currentTimeMillis()
    val alarms = alarms(context)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
      alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, broadcast(context, OVER))
    } else {
      alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, broadcast(context, OVER))
    }

    val notifications = notifications(context)
    notifications.cancel(OVER_ID)
    notifications.notify(RUNNING_ID, runningNote(context, rest))
  }

  /** Stays until the rest is over: in the shade, on the lock screen, and from Android 16 beside the camera. */
  private fun runningNote(context: Context, rest: Rest): Notification {
    val note = note(context, RUNNING_CHANNEL)
      .setContentTitle("Next: ${rest.title}")
      .setContentText(rest.text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .addAction(action(context, ADD, "+30 seconds"))
      .addAction(action(context, SKIP, "Skip rest"))
      .addExtras(Bundle().apply { putBoolean(Notification.EXTRA_REQUEST_PROMOTED_ONGOING, true) })

    if (Build.VERSION.SDK_INT >= ANDROID_17) {
      note.setStyle(Android17.timer(rest.endsAt, rest.text))
    } else {
      note.setWhen(rest.endsAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
    }
    return note.build()
  }

  /** Goes away by itself after a few minutes. */
  private fun overNote(context: Context, title: String, text: String): Notification {
    val note = note(context, OVER_CHANNEL)
      .setContentTitle("Rest over")
      .setContentText("Next: $title, $text")
      .setAutoCancel(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) note.setTimeoutAfter(5 * 60_000)
    return note.build()
  }

  private fun note(context: Context, channel: String): Notification.Builder {
    val note = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, channel)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    return note
      .setSmallIcon(R.drawable.rest_timer)
      .setVisibility(Notification.VISIBILITY_PUBLIC) // readable on the lock screen
      .setContentIntent(open?.let { PendingIntent.getActivity(context, 0, it, FLAGS) })
  }

  private fun action(context: Context, name: String, label: String): Notification.Action =
    Notification.Action.Builder(null, label, broadcast(context, name)).build()

  private fun broadcast(context: Context, action: String): PendingIntent {
    val intent = Intent(context, RestTimerReceiver::class.java)
      .setAction(action)
      .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
    return PendingIntent.getBroadcast(context, 0, intent, FLAGS)
  }

  /** Counts as an alarm, so it also comes through in silent mode and with the battery saver on. */
  private fun vibrate(context: Context) {
    @Suppress("DEPRECATION")
    val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    val pattern = longArrayOf(0, 300, 150, 300, 150, 500)
    val alarm = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val attributes = VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM)
      vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1), attributes)
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      @Suppress("DEPRECATION")
      vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1), alarm)
    } else {
      @Suppress("DEPRECATION")
      vibrator.vibrate(pattern, -1, alarm)
    }
  }

  /**
   * The phone's own sound for notifications, as loud as those are, and silent when they are. With music on, it
   * comes through the headphones.
   */
  private fun play(context: Context) {
    val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION) ?: return // set to none
    val ringtone = RingtoneManager.getRingtone(context.applicationContext, sound) ?: return
    ringtone.audioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    playing = ringtone
    ringtone.play()
  }

  private fun notifications(context: Context): NotificationManager {
    val manager = context.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Neither makes a sound or vibrates. Those come separately at the end, so they work with the app open too.
      val running = NotificationChannel(RUNNING_CHANNEL, "Rest timer", NotificationManager.IMPORTANCE_DEFAULT)
      val over = NotificationChannel(OVER_CHANNEL, "Rest over", NotificationManager.IMPORTANCE_HIGH)
      for (channel in listOf(running, over)) {
        channel.setSound(null, null)
        channel.enableVibration(false)
        channel.setShowBadge(false)
        manager.createNotificationChannel(channel)
      }
    }
    return manager
  }

  /** Kept apart, so older versions never load it. */
  @TargetApi(ANDROID_17)
  private object Android17 {
    /** Made for timers: the time left in large figures, with the exercise where other styles show the text. */
    fun timer(endsAt: Long, exercise: String): Notification.Style {
      val left = Notification.Metric.TimeDifference.forTimer(
        Instant.ofEpochMilli(endsAt),
        Notification.Metric.TimeDifference.FORMAT_CHRONOMETER,
      )
      return Notification.MetricStyle().addMetric(Notification.Metric(left, exercise)).setCriticalMetric(0)
    }
  }

  private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)
  private fun store(context: Context) = context.getSharedPreferences("rest-timer", Context.MODE_PRIVATE)

  private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
}
