package ai.wake.alarm

import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

/** Twin of src/domain/schedule.ts. Both are tested against tests/fixtures/schedule.json. */
object AlarmTime {
  /** `days` uses 0 = Sunday. An empty list means a one-time alarm on `onceDate` (YYYY-MM-DD). */
  fun next(hour: Int, minute: Int, days: List<Int>, onceDate: String?, now: Long, zone: TimeZone = TimeZone.getDefault()): Long? {
    if (days.isEmpty()) {
      val parts = onceDate?.split("-")?.mapNotNull { it.toIntOrNull() }
      if (parts?.size != 3) return null
      return wall(zone, parts[0], parts[1] - 1, parts[2], hour, minute).takeIf { it > now }
    }
    val today = GregorianCalendar(zone).apply { timeInMillis = now }
    for (offset in 0..7) {
      val at = wall(zone, today.get(Calendar.YEAR), today.get(Calendar.MONTH), today.get(Calendar.DAY_OF_MONTH) + offset, hour, minute)
      val weekday = GregorianCalendar(zone).apply { timeInMillis = at }.get(Calendar.DAY_OF_WEEK) - 1
      if (at > now && weekday in days) return at
    }
    return null
  }

  /**
   * The registered time, if it has just passed without being delivered. Rescheduling in that gap
   * (a clock sync at 07:00:00, a slow broadcast, a reboot across the alarm) must not skip to tomorrow.
   */
  fun owed(registered: Long?, hour: Int, minute: Int, days: List<Int>, onceDate: String?, now: Long, zone: TimeZone = TimeZone.getDefault()): Long? =
    registered?.takeIf { it <= now && now - it < OWED_MS && next(hour, minute, days, onceDate, it - 1, zone) == it }
  const val OWED_MS = 10 * 60_000L

  /** Starts of the gentle sound for a main alarm at `main`. */
  fun preTimes(pre: PreAlarm, main: Long): List<Long> {
    val start = main - pre.minutes * 60_000L
    return if (pre.chimes) generateSequence(start) { it + pre.every * 60_000L }.takeWhile { it < main }.toList() else listOf(start)
  }
  /** Twin of preVolume in schedule.ts. */
  fun preVolume(from: Float, start: Long, main: Long, now: Long): Float {
    val k = ((now - start).toDouble() / maxOf(1, main - start)).coerceIn(0.0, 1.0)
    return (from + (0.8 - from) * Math.pow(k, 1.5)).toFloat()
  }

  private fun wall(zone: TimeZone, year: Int, month: Int, day: Int, hour: Int, minute: Int): Long {
    val c = GregorianCalendar(zone).apply { clear(); set(year, month, day, hour, minute, 0) }
    val at = c.timeInMillis
    // When clocks go back an hour happens twice and Calendar picks the second. Ring at the first.
    val earlier = GregorianCalendar(zone).apply { timeInMillis = at - 3_600_000 }
    val same = earlier.get(Calendar.HOUR_OF_DAY) == c.get(Calendar.HOUR_OF_DAY) && earlier.get(Calendar.MINUTE) == c.get(Calendar.MINUTE)
    return if (same) earlier.timeInMillis else at
  }
}
