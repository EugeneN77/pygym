package com.pygym.spirewarden.core

import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/** Generates the game's sound effects as 16-bit mono PCM, so the app ships no audio files. */
object Synth {
    const val RATE = 22050
    private const val TAU = 2.0 * PI

    fun render(sound: Sound): ShortArray = when (sound) {
        Sound.CAST -> sweep(0.13, 700.0, 1700.0, 0.32, sparkle = true)
        Sound.HIT -> crunch(0.26, 0.5, 140.0, 60.0)
        Sound.DIVE -> sweep(0.45, 1100.0, 350.0, 0.16, vibrato = 18.0)
        Sound.PLAYER_DOWN -> crunch(1.1, 0.6, 420.0, 50.0, square = true)
        Sound.RUNE -> arpeggio(doubleArrayOf(660.0, 880.0, 1320.0), 0.1, 0.28)
        Sound.SHIELD_BREAK -> glass(0.32, 0.32)
        Sound.EXTRA_LIFE -> arpeggio(doubleArrayOf(523.0, 659.0, 784.0, 1046.0), 0.12, 0.28)
        Sound.WAVE_START -> arpeggio(doubleArrayOf(392.0, 523.0, 659.0, 784.0), 0.14, 0.22, triangle = true)
        Sound.EMBER -> sweep(0.08, 320.0, 200.0, 0.10)
    }

    private fun toPcm(buf: DoubleArray): ShortArray =
        ShortArray(buf.size) { (buf[it].coerceIn(-1.0, 1.0) * 32767).toInt().toShort() }

    private fun env(t: Double, dur: Double, attack: Double = 0.005): Double {
        val a = if (t < attack) t / attack else 1.0
        val d = (1.0 - t / dur).coerceAtLeast(0.0)
        return a * d * d
    }

    private fun sweep(dur: Double, f0: Double, f1: Double, vol: Double, sparkle: Boolean = false, vibrato: Double = 0.0): ShortArray {
        val n = (dur * RATE).toInt()
        val out = DoubleArray(n)
        var ph = 0.0
        var ph2 = 0.0
        for (i in 0 until n) {
            val t = i.toDouble() / RATE
            val u = t / dur
            var f = f0 * (f1 / f0).pow(u)
            if (vibrato > 0) f *= 1.0 + 0.04 * sin(TAU * vibrato * t)
            ph += TAU * f / RATE
            ph2 += TAU * f * 2.01 / RATE
            var s = sin(ph)
            if (sparkle) s = 0.7 * s + 0.3 * sin(ph2)
            out[i] = s * vol * env(t, dur)
        }
        return toPcm(out)
    }

    private fun crunch(dur: Double, vol: Double, f0: Double, f1: Double, square: Boolean = false): ShortArray {
        val n = (dur * RATE).toInt()
        val out = DoubleArray(n)
        val rnd = Random(42)
        var lp = 0.0
        var ph = 0.0
        for (i in 0 until n) {
            val t = i.toDouble() / RATE
            val u = t / dur
            val cutoff = 0.5 * exp(-3.0 * u) + 0.02
            lp += (rnd.nextDouble(-1.0, 1.0) - lp) * cutoff
            val f = f0 * (f1 / f0).pow(u)
            ph += TAU * f / RATE
            var tone = sin(ph)
            if (square) tone = if (tone >= 0) 0.6 else -0.6
            out[i] = (lp * 1.6 + tone * 0.5) * vol * env(t, dur, 0.002)
        }
        return toPcm(out)
    }

    private fun glass(dur: Double, vol: Double): ShortArray {
        val n = (dur * RATE).toInt()
        val out = DoubleArray(n)
        val rnd = Random(7)
        var prev = 0.0
        var ph = 0.0
        for (i in 0 until n) {
            val t = i.toDouble() / RATE
            val noise = rnd.nextDouble(-1.0, 1.0)
            val hp = noise - prev
            prev = noise
            val f = 1500.0 * (800.0 / 1500.0).pow(t / dur)
            ph += TAU * f / RATE
            val trem = 0.6 + 0.4 * sin(TAU * 30 * t)
            out[i] = (hp * 0.35 + sin(ph) * 0.6 * trem) * vol * env(t, dur, 0.002)
        }
        return toPcm(out)
    }

    private fun arpeggio(notes: DoubleArray, noteDur: Double, vol: Double, triangle: Boolean = false): ShortArray {
        val tail = noteDur * 1.5
        val dur = noteDur * (notes.size - 1) + tail
        val n = (dur * RATE).toInt()
        val out = DoubleArray(n)
        for ((k, f) in notes.withIndex()) {
            val start = (k * noteDur * RATE).toInt()
            val len = (tail * RATE).toInt()
            for (j in 0 until len) {
                val idx = start + j
                if (idx >= n) break
                val t = j.toDouble() / RATE
                val p = (f * t) % 1.0
                val s = if (triangle) 4.0 * kotlin.math.abs(p - 0.5) - 1.0 else sin(TAU * p)
                out[idx] += s * vol * env(t, tail)
            }
        }
        return toPcm(out)
    }

    /** Wraps PCM samples in a WAV container. */
    fun wav(samples: ShortArray): ByteArray {
        val dataLen = samples.size * 2
        val b = ByteArray(44 + dataLen)
        fun str(off: Int, s: String) { for (i in s.indices) b[off + i] = s[i].code.toByte() }
        fun i32(off: Int, v: Int) { for (i in 0..3) b[off + i] = (v shr (8 * i)).toByte() }
        fun i16(off: Int, v: Int) { b[off] = v.toByte(); b[off + 1] = (v shr 8).toByte() }
        str(0, "RIFF"); i32(4, 36 + dataLen); str(8, "WAVE")
        str(12, "fmt "); i32(16, 16); i16(20, 1); i16(22, 1)
        i32(24, RATE); i32(28, RATE * 2); i16(32, 2); i16(34, 16)
        str(36, "data"); i32(40, dataLen)
        var o = 44
        for (s in samples) { i16(o, s.toInt()); o += 2 }
        return b
    }
}
