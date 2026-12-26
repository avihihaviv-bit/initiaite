package ai.wake.focus

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class FocusTimeTest {
  private val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }

  @Test
  fun matchesTheVectorsSharedWithTypeScript() {
    val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "tests/fixtures/focus.json") }.first { it.exists() }
    val vectors = JSONArray(file.readText())
    for (i in 0 until vectors.length()) {
      val v = vectors.getJSONObject(i)
      val got = FocusTime.window(Rule.from(v.put("apps", JSONArray()).let { org.json.JSONObject(it.toString()).apply { put("start", org.json.JSONObject.NULL); put("end", org.json.JSONObject.NULL) } }), iso.parse(v.getString("now"))!!.time, TimeZone.getTimeZone(v.getString("tz")))
      val want = if (v.isNull("start")) null else v.getString("start") to v.getString("end")
      assertEquals(v.getString("name"), want, got?.let { iso.format(it.first) to iso.format(it.second) })
    }
  }

  @Test
  fun aSessionEndsByItself() {
    val r = Rule(true, listOf("a"), emptyList(), 0, 0, 100, 200)
    assertEquals(mapOf("a" to 200L), FocusTime.blocked(listOf(r), 150))
    assertEquals(emptyMap<String, Long>(), FocusTime.blocked(listOf(r), 200))
    assertEquals(100L, FocusTime.nextStart(listOf(r), 50))
    assertNull(FocusTime.nextStart(listOf(r), 250))
  }
}
