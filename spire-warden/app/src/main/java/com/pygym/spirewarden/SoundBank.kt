package com.pygym.spirewarden

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import com.pygym.spirewarden.core.Sound
import com.pygym.spirewarden.core.Synth
import java.io.File

/** Synthesizes each effect to a WAV in the cache dir once, then plays it through a SoundPool. */
class SoundBank(context: Context) {
    private val pool = SoundPool.Builder()
        .setMaxStreams(8)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        )
        .build()

    @Volatile
    private var ids = IntArray(Sound.entries.size) { 0 }

    init {
        val dir = File(context.cacheDir, "sfx").apply { mkdirs() }
        Thread {
            val loaded = IntArray(Sound.entries.size)
            for (s in Sound.entries) {
                val f = File(dir, "${s.name.lowercase()}_v1.wav")
                if (!f.exists()) f.writeBytes(Synth.wav(Synth.render(s)))
                loaded[s.ordinal] = pool.load(f.absolutePath, 1)
            }
            ids = loaded
        }.start()
    }

    fun play(s: Sound) {
        val id = ids[s.ordinal]
        if (id != 0) pool.play(id, 1f, 1f, if (s == Sound.PLAYER_DOWN) 2 else 1, 0, 1f)
    }

    fun release() = pool.release()
}
