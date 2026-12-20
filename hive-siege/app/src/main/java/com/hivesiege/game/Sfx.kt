package com.hivesiege.game

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import com.hivesiege.game.engine.GameEvent
import java.io.File

/** Plays the synthesized effects through a SoundPool (written once to the cache as WAV files). */
class Sfx(context: Context) {
    private val pool = SoundPool.Builder()
        .setMaxStreams(8)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        )
        .build()
    private val ids = HashMap<GameEvent, Int>()

    init {
        val dir = File(context.cacheDir, "sfx").apply { mkdirs() }
        for (e in GameEvent.entries) {
            val f = File(dir, "${e.name.lowercase()}.wav")
            f.writeBytes(Synth.wav(Synth.sound(e)))
            ids[e] = pool.load(f.path, 1)
        }
    }

    fun play(e: GameEvent) {
        val id = ids[e] ?: return
        val vol = when (e) {
            GameEvent.BARRIER_HIT -> 0.35f
            GameEvent.SHOOT -> 0.6f
            else -> 1f
        }
        pool.play(id, vol, vol, 1, 0, 1f)
    }

    fun release() = pool.release()
}
