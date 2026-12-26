package ai.wake.alarm

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class AlarmTimeTest {
  private val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }

  @Test
  fun matchesTheVectorsSharedWithTypeScript() {
    val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "tests/fixtures/schedule.json") }.first { it.exists() }
    val vectors = JSONArray(file.readText())
    for (i in 0 until vectors.length()) {
      val v = vectors.getJSONObject(i)
      val days = v.getJSONArray("days").let { d -> (0 until d.length()).map { d.getInt(it) } }
      val once = if (v.isNull("onceDate")) null else v.getString("onceDate")
      val got = AlarmTime.next(v.getInt("hour"), v.getInt("minute"), days, once, iso.parse(v.getString("now"))!!.time, TimeZone.getTimeZone(v.getString("tz")))
      assertEquals(v.getString("name"), if (v.isNull("next")) null else v.getString("next"), got?.let { iso.format(it) })
    }
  }

  @Test
  fun anAlarmThatJustPassedUndeliveredIsStillOwed() {
    val utc = TimeZone.getTimeZone("UTC")
    val due = iso.parse("2027-01-04T07:00:00Z")!!.time // a Monday
    val owed = { registered: Long?, minute: Int, days: List<Int>, now: Long -> AlarmTime.owed(registered, 7, minute, days, null, now, utc) }
    assertEquals(due, owed(due, 0, listOf(1), due + 5))
    assertNull("not due yet", owed(due, 0, listOf(1), due - 1))
    assertNull("too long ago", owed(due, 0, listOf(1), due + AlarmTime.OWED_MS))
    assertNull("time was edited", owed(due, 30, listOf(1), due + 5))
    assertNull("day was removed", owed(due, 0, listOf(2), due + 5))
    assertNull("already delivered", owed(null, 0, listOf(1), due + 5))
  }

  private val base = StoredAlarm("a", true, "", 7, 0, listOf(1), null, "aurora", true, true, false, 5, 2)

  @Test
  fun gentleSoundNeverMovesTheMainAlarm() {
    val main = 1_000_000_000_000L
    val ramp = PreAlarm(10, "dawn", 0.08f, false, 5)
    assertEquals(listOf(main - 600_000), AlarmTime.preTimes(ramp, main))
    assertEquals(listOf(main - 900_000, main - 600_000, main - 300_000), AlarmTime.preTimes(PreAlarm(15, "dawn", 0.08f, true, 5), main))
    assertEquals(base.next(main), base.copy(pre = ramp).next(main))
    assertEquals(0.08f, AlarmTime.preVolume(0.08f, 0, 10, 0), 0.001f)
    assertEquals(0.8f, AlarmTime.preVolume(0.08f, 0, 10, 10), 0.001f)
  }

  @Test
  fun exactTimesAndSkippedOccurrences() {
    assertEquals(5_000L, base.copy(exactAt = 5_000).next(4_999))
    assertNull(base.copy(exactAt = 5_000).next(5_000))
    assertEquals(5_000L, base.copy(exactAt = 5_000).owed(5_000, 5_100))
    val now = 1_800_000_000_000L
    val first = base.next(now)!!
    assertEquals(base.next(first), base.copy(skipUntil = first).next(now))
    assertNull(base.copy(skipUntil = first).owed(first, first + 5))
  }

  @Test
  fun storedAlarmSurvivesARoundTrip() {
    val a = base.copy(exactAt = 7, skipUntil = 9, pre = PreAlarm(15, "rain", 0.25f, true, 3))
    assertEquals(a, StoredAlarm.from(org.json.JSONObject(a.json().toString())))
    assertEquals(base, StoredAlarm.from(org.json.JSONObject(base.json().toString())))
  }
}
