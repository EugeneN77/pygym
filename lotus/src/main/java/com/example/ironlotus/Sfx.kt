package com.example.ironlotus

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack

/** Plays [Cue] sounds. Never throws: if audio is unavailable it stays silent. */
class Sfx {
    private val tracks = HashMap<Cue, AudioTrack?>()

    fun play(cues: List<Cue>) {
        for (c in cues) {
            val t = tracks.getOrPut(c) { build(Sounds.pcm(c, RATE)) } ?: continue
            try {
                if (t.playState == AudioTrack.PLAYSTATE_PLAYING) t.stop()
                t.reloadStaticData()
                t.play()
            } catch (e: Exception) {
                // Audio is a nicety; never let it break the game.
            }
        }
    }

    fun release() {
        tracks.values.forEach { it?.release() }
        tracks.clear()
    }

    private fun build(pcm: ShortArray): AudioTrack? = try {
        AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build(),
            )
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(pcm.size * 2)
            .build()
            .also { it.write(pcm, 0, pcm.size) }
    } catch (e: Exception) {
        null
    }

    private companion object {
        const val RATE = 22050
    }
}
