package ai.wake.alarm

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri

object Preview {
  private var player: MediaPlayer? = null
  @Synchronized
  fun play(c: Context, sound: String) {
    stop()
    val p = MediaPlayer()
    try {
      p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
      p.setDataSource(c, Uri.parse(if (sound.startsWith("file:")) sound else "android.resource://${c.packageName}/raw/wake_$sound"))
      p.isLooping = true
      p.prepare()
      p.start()
      player = p
    } catch (e: Exception) {
      p.release()
      throw e
    }
  }
  @Synchronized
  fun level(v: Float) { runCatching { player?.setVolume(v.coerceIn(0f, 1f), v.coerceIn(0f, 1f)) } }
  @Synchronized
  fun stop() { player?.release(); player = null }
}
