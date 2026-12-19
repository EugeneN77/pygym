package com.example.snake

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack

/** Plays the eat and death sounds. Never throws: if audio is unavailable it stays silent. */
class Beeper {
    private var eatTrack: AudioTrack? = null
    private var dieTrack: AudioTrack? = null

    fun eat() = play(eatTrack ?: build(Tones.square(1046.0, 0.05, RATE)).also { eatTrack = it })

    fun die() = play(dieTrack ?: build(Tones.sweep(523.0, 130.0, 0.35, RATE)).also { dieTrack = it })

    fun release() {
        eatTrack?.release(); dieTrack?.release()
        eatTrack = null; dieTrack = null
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

    private fun play(track: AudioTrack?) {
        track ?: return
        try {
            if (track.playState == AudioTrack.PLAYSTATE_PLAYING) track.stop()
            track.reloadStaticData()
            track.play()
        } catch (e: Exception) {
            // Audio is a nicety; never let it break the game.
        }
    }

    private companion object {
        const val RATE = 22050
    }
}
