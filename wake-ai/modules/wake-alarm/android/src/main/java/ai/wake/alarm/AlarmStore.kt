package ai.wake.alarm

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Gentle sound before the main alarm. Its schedule never touches the main one. */
data class PreAlarm(val minutes: Int, val sound: String, val from: Float, val chimes: Boolean, val every: Int) {
  fun json(): JSONObject = JSONObject().put("minutes", minutes).put("sound", sound).put("from", from.toDouble()).put("mode", if (chimes) "chimes" else "ramp").put("every", every)
  companion object {
    fun from(o: JSONObject?) = o?.let { PreAlarm(it.optInt("minutes", 10).coerceIn(1, 60), it.optString("sound", "dawn"), it.optDouble("from", 0.08).toFloat().coerceIn(0.02f, 0.5f), it.optString("mode") == "chimes", it.optInt("every", 5).coerceIn(1, 30)) }
  }
}

data class StoredAlarm(
  val id: String,
  val enabled: Boolean,
  val label: String,
  val hour: Int,
  val minute: Int,
  val days: List<Int>,
  val onceDate: String?,
  val sound: String,
  val gentle: Boolean,
  val vibrate: Boolean,
  val hasChallenge: Boolean,
  val snoozeMinutes: Int,
  val snoozeMax: Int,
  /** Exact moment for timers, naps and follow-ups; replaces the wall-clock fields. */
  val exactAt: Long? = null,
  /** Occurrences up to this moment are skipped. */
  val skipUntil: Long = 0,
  val pre: PreAlarm? = null
) {
  fun next(now: Long): Long? = if (exactAt != null) exactAt.takeIf { it > now } else AlarmTime.next(hour, minute, days, onceDate, maxOf(now, skipUntil))
  /** See AlarmTime.owed. */
  fun owed(registered: Long?, now: Long): Long? =
    if (exactAt != null) registered?.takeIf { it == exactAt && it <= now && now - it < AlarmTime.OWED_MS }
    else AlarmTime.owed(registered, hour, minute, days, onceDate, now)?.takeIf { it > skipUntil }

  fun json(): JSONObject = JSONObject()
    .put("id", id).put("enabled", enabled).put("label", label).put("hour", hour).put("minute", minute)
    .put("days", JSONArray(days)).put("onceDate", onceDate ?: JSONObject.NULL).put("sound", sound)
    .put("gentle", gentle).put("vibrate", vibrate).put("hasChallenge", hasChallenge)
    .put("snoozeMinutes", snoozeMinutes).put("snoozeMax", snoozeMax)
    .put("exactAt", exactAt ?: JSONObject.NULL).put("skipUntil", skipUntil).put("pre", pre?.json() ?: JSONObject.NULL)

  companion object {
    fun from(o: JSONObject): StoredAlarm {
      val days = o.optJSONArray("days") ?: JSONArray()
      return StoredAlarm(
        o.getString("id"), o.optBoolean("enabled", true), o.optString("label"), o.getInt("hour"), o.getInt("minute"),
        (0 until days.length()).map { days.getInt(it) },
        if (o.isNull("onceDate")) null else o.optString("onceDate"),
        o.optString("sound", "aurora"), o.optBoolean("gentle", true), o.optBoolean("vibrate", true),
        o.optBoolean("hasChallenge", false), o.optInt("snoozeMinutes", 5), o.optInt("snoozeMax", 0),
        if (o.isNull("exactAt")) null else o.getLong("exactAt"), if (o.isNull("skipUntil")) 0 else o.getLong("skipUntil"), PreAlarm.from(o.optJSONObject("pre"))
      )
    }
  }
}

/** One occurrence being rung or snoozed. */
data class Ring(val alarmId: String, val label: String, val scheduledAt: Long, val rangAt: Long, val snoozes: Int, val snoozeMax: Int, val hasChallenge: Boolean) {
  fun json(): JSONObject = JSONObject().put("alarmId", alarmId).put("label", label).put("scheduledAt", scheduledAt)
    .put("rangAt", rangAt).put("snoozes", snoozes).put("snoozeMax", snoozeMax).put("hasChallenge", hasChallenge)

  companion object {
    fun from(o: JSONObject) = Ring(o.getString("alarmId"), o.optString("label"), o.getLong("scheduledAt"), o.getLong("rangAt"), o.optInt("snoozes"), o.optInt("snoozeMax"), o.optBoolean("hasChallenge"))
  }
}

/** Device-protected storage, so alarms survive a reboot even before the phone is first unlocked. */
class AlarmStore(context: Context) {
  private val prefs: SharedPreferences =
    context.applicationContext.createDeviceProtectedStorageContext().getSharedPreferences("wake_alarms", Context.MODE_PRIVATE)

  var alarms: List<StoredAlarm>
    get() = prefs.getString("alarms", null)?.let { s ->
      val a = JSONArray(s)
      (0 until a.length()).map { StoredAlarm.from(a.getJSONObject(it)) }
    } ?: emptyList()
    set(value) = put("alarms", JSONArray(value.map { it.json() }).toString())

  var ringing: Ring?
    get() = prefs.getString("ringing", null)?.let { Ring.from(JSONObject(it)) }
    set(value) = put("ringing", value?.json()?.toString())

  /** A snoozed occurrence and when it rings again. */
  var snoozed: Pair<Ring, Long>?
    get() = prefs.getString("snoozed", null)?.let { val o = JSONObject(it); Ring.from(o) to o.getLong("until") }
    set(value) = put("snoozed", value?.let { it.first.json().put("until", it.second).toString() })

  /** What is currently registered with AlarmManager: alarm id to trigger time. */
  var scheduled: Map<String, Long>
    get() = prefs.getString("scheduled", null)?.let { s -> val o = JSONObject(s); o.keys().asSequence().associateWith { o.getLong(it) } } ?: emptyMap()
    set(value) = put("scheduled", JSONObject(value).toString())

  /** Durable journal that JS drains into SQLite; nothing is lost if the UI never opened. */
  @Synchronized
  fun log(type: String, ring: Ring?, extra: Map<String, Any?> = emptyMap()) {
    val a = JSONArray(prefs.getString("events", "[]"))
    val e = JSONObject().put("id", UUID.randomUUID().toString()).put("type", type).put("at", System.currentTimeMillis())
    ring?.json()?.let { r -> r.keys().forEach { k -> e.put(k, r.get(k)) } }
    extra.forEach { (k, v) -> e.put(k, v) }
    a.put(e)
    while (a.length() > 500) a.remove(0)
    put("events", a.toString())
  }
  /** Bedtime reminder: {hour, minute, days, title, body}, or nothing. */
  var bedtime: JSONObject?
    get() = prefs.getString("bedtime", null)?.let(::JSONObject)
    set(v) = put("bedtime", v?.toString())
  fun events(): String = prefs.getString("events", "[]") ?: "[]"
  @Synchronized
  fun acknowledge(ids: Set<String>) {
    val a = JSONArray(events())
    val keep = JSONArray()
    for (i in 0 until a.length()) if (a.getJSONObject(i).getString("id") !in ids) keep.put(a.get(i))
    put("events", keep.toString())
  }

  // commit, not apply: the process may be killed straight after an alarm is handled.
  private fun put(key: String, value: String?) { prefs.edit().putString(key, value).commit() }
}
