package app.openfitness.healthconnect

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.InsertRecordsResponse
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.RecordIdFilter
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.BodyFatRecord
import android.health.connect.datatypes.InstantRecord
import android.health.connect.datatypes.Record as HealthRecord
import android.health.connect.datatypes.WeightRecord
import android.os.Build
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import java.time.Duration
import java.time.Instant
import java.util.concurrent.Executors

/** Talks to Android's Health Connect. It only ever touches records of this app, other than reading weigh-ins. */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
class HealthStore private constructor(private val context: Context, private val manager: HealthConnectManager) {
  private val worker = Executors.newSingleThreadExecutor()

  fun save(entries: List<HealthEntry>, promise: Promise) {
    // Android refuses numbers that no one could have, and one of those would hold up everything after it.
    val records = entries.mapNotNull { entry -> runCatching { entry.toRecord() }.getOrNull() }
    if (records.isEmpty()) return promise.resolve(null)
    manager.insertRecords(records, worker, Answer<InsertRecordsResponse>(promise))
  }

  fun remove(kind: String, ids: List<String>, promise: Promise) {
    val filters = ids.map { RecordIdFilter.fromClientRecordId(recordClass(kind), it) }
    manager.deleteRecords(filters, worker, Answer<Void>(promise))
  }

  fun clear(kind: String, promise: Promise) {
    val always = TimeInstantRangeFilter.Builder()
      .setStartTime(Instant.EPOCH)
      .setEndTime(Instant.now().plus(Duration.ofDays(1)))
      .build()
    manager.deleteRecords(recordClass(kind), always, worker, Answer<Void>(promise))
  }

  fun read(kind: String, since: Long, promise: Promise) =
    if (kind == "fat") read(BodyFatRecord::class.java, since, promise) { it.percentage.value }
    else read(WeightRecord::class.java, since, promise) { it.weight.inGrams / 1000 }

  private fun <T : InstantRecord> read(type: Class<T>, since: Long, promise: Promise, valueOf: (T) -> Double) {
    val time = TimeInstantRangeFilter.Builder().setStartTime(Instant.ofEpochMilli(since)).build()
    val request = ReadRecordsRequestUsingFilters.Builder(type).setTimeRangeFilter(time).build()
    val answer = Answer<ReadRecordsResponse<T>>(promise) { response ->
      response.records
        .filter { it.metadata.dataOrigin.packageName != context.packageName }
        .map { mapOf("id" to it.metadata.id, "at" to it.time.toEpochMilli().toDouble(), "value" to valueOf(it)) }
    }
    manager.readRecords(request, worker, answer)
  }

  fun openSettings() {
    val inApp = Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
      .putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
    for (page in listOf(Intent(HOME_PAGE), inApp)) {
      try {
        return context.startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (_: ActivityNotFoundException) {
        // Then the next one
      }
    }
  }

  companion object {
    /** Its first page. Android has no name for this one, though its own library uses it as well. */
    private const val HOME_PAGE = "android.health.connect.action.HEALTH_HOME_SETTINGS"

    fun open(context: Context): HealthStore? =
      context.getSystemService(HealthConnectManager::class.java)?.let { HealthStore(context, it) }
  }
}

/** Hands what Android answers over to JavaScript, or only that it's done, for calls that have no answer. */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
private class Answer<T>(private val promise: Promise, private val read: ((T) -> Any?)? = null) :
  OutcomeReceiver<T, HealthConnectException> {
  override fun onResult(result: T) = promise.resolve(read?.invoke(result))

  override fun onError(error: HealthConnectException) =
    promise.reject(CodedException("ERR_HEALTH_CONNECT", "${error.message} (${error.errorCode})", error))
}
