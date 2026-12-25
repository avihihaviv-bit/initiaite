package ai.wake.alarm

import org.json.JSONArray
import org.junit.Assert.assertEquals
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
}
