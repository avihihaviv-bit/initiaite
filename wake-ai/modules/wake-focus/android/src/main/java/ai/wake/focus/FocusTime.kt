package ai.wake.focus

import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

data class Rule(val enabled: Boolean, val apps: List<String>, val days: List<Int>, val from: Int, val to: Int, val start: Long?, val end: Long?) {
  companion object {
    fun from(o: JSONObject): Rule {
      val ints = { a: JSONArray? -> (0 until (a?.length() ?: 0)).map { a!!.getInt(it) } }
      val apps = o.optJSONArray("apps") ?: JSONArray()
      return Rule(o.optBoolean("enabled", true), (0 until apps.length()).map { apps.getString(it) }, ints(o.optJSONArray("days")), o.optInt("from"), o.optInt("to"),
        if (o.isNull("start")) null else o.getLong("start"), if (o.isNull("end")) null else o.getLong("end"))
    }
    fun list(json: String) = JSONArray(json).let { a -> (0 until a.length()).map { from(a.getJSONObject(it)) } }
  }
}

/** Twin of src/domain/focus.ts. Both run tests/fixtures/focus.json. */
object FocusTime {
  fun window(r: Rule, now: Long, zone: TimeZone = TimeZone.getDefault()): Pair<Long, Long>? {
    if (!r.enabled) return null
    val fixedStart = r.start
    val fixedEnd = r.end
    if (fixedStart != null && fixedEnd != null) return if (fixedEnd > now && fixedEnd > fixedStart) Pair(fixedStart, fixedEnd) else null
    val today = GregorianCalendar(zone).apply { timeInMillis = now }
    val at = { offset: Int, minutes: Int -> GregorianCalendar(zone).apply { clear(); set(today.get(Calendar.YEAR), today.get(Calendar.MONTH), today.get(Calendar.DAY_OF_MONTH) + offset, minutes / 60, minutes % 60, 0) } }
    for (i in -1..7) {
      if (at(i, 720).get(Calendar.DAY_OF_WEEK) - 1 !in r.days) continue
      val end = at(if (r.to <= r.from) i + 1 else i, r.to).timeInMillis
      if (end > now) return at(i, r.from).timeInMillis to end
    }
    return null
  }
  /** Package to the moment its block ends. */
  fun blocked(rules: List<Rule>, now: Long): Map<String, Long> {
    val out = HashMap<String, Long>()
    for (r in rules) window(r, now)?.takeIf { it.first <= now }?.let { (_, end) -> r.apps.forEach { out[it] = maxOf(out[it] ?: 0, end) } }
    return out
  }
  /** The next moment a block starts. */
  fun nextStart(rules: List<Rule>, now: Long): Long? = rules.mapNotNull { r ->
    val w = window(r, now)
    if (w == null || w.first > now) w?.first else window(r, w.second)?.first?.takeIf { it > now }
  }.minOrNull()
}
