package com.example.ironlotus

import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.sin

/** Generates the short retro sounds as 16-bit mono PCM. */
object Tones {
    const val VOLUME = 0.2f
    private const val EDGE_S = 0.004

    fun square(freq: Double, seconds: Double, rate: Int): ShortArray = render(seconds, rate) { freq }

    /** Square wave whose pitch glides exponentially from [from] to [to]. */
    fun sweep(from: Double, to: Double, seconds: Double, rate: Int): ShortArray =
        render(seconds, rate) { t -> from * exp(ln(to / from) * t / seconds) }

    /** Repeatable white noise fading with time constant [decay] seconds. */
    fun noise(seconds: Double, rate: Int, decay: Double): ShortArray {
        val n = (seconds * rate).toInt()
        val out = ShortArray(n)
        var seed = 0x2545F491
        val peak = VOLUME * Short.MAX_VALUE
        for (i in 0 until n) {
            seed = seed * 1103515245 + 12345
            val r = ((seed ushr 8) and 0xFFFF) / 32768.0 - 1.0
            val t = i.toDouble() / rate
            val edge = min(1.0, t / EDGE_S)
            out[i] = (r * exp(-t / decay) * edge * peak).toInt().toShort()
        }
        return out
    }

    fun join(vararg parts: ShortArray): ShortArray {
        val out = ShortArray(parts.sumOf { it.size })
        var at = 0
        for (p in parts) {
            p.copyInto(out, at)
            at += p.size
        }
        return out
    }

    fun mix(a: ShortArray, b: ShortArray): ShortArray = ShortArray(maxOf(a.size, b.size)) { i ->
        val s = (if (i < a.size) a[i].toInt() else 0) + (if (i < b.size) b[i].toInt() else 0)
        s.coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
    }

    private inline fun render(seconds: Double, rate: Int, freqAt: (Double) -> Double): ShortArray {
        val n = (seconds * rate).toInt()
        val out = ShortArray(n)
        var phase = 0.0
        val peak = VOLUME * Short.MAX_VALUE
        for (i in 0 until n) {
            val t = i.toDouble() / rate
            phase += 2 * PI * freqAt(t) / rate
            val env = min(1.0, min(t / EDGE_S, (seconds - t) / EDGE_S)).coerceAtLeast(0.0)
            val v = if (sin(phase) >= 0) 1.0 else -1.0
            out[i] = (v * env * peak).toInt().toShort()
        }
        return out
    }
}

/** The sound for each [Cue]. */
object Sounds {
    fun pcm(cue: Cue, rate: Int): ShortArray = with(Tones) {
        when (cue) {
            Cue.START -> join(square(660.0, 0.08, rate), square(990.0, 0.18, rate))
            Cue.HIT -> mix(noise(0.08, rate, 0.02), sweep(220.0, 90.0, 0.07, rate))
            Cue.BLOCK -> join(square(1320.0, 0.03, rate), square(880.0, 0.03, rate))
            Cue.KO -> mix(sweep(500.0, 60.0, 0.55, rate), noise(0.3, rate, 0.12))
            Cue.SPECIAL -> sweep(300.0, 1400.0, 0.16, rate)
            Cue.WIN -> join(square(523.0, 0.09, rate), square(659.0, 0.09, rate), square(784.0, 0.09, rate), square(1046.0, 0.22, rate))
            Cue.LOSE -> join(square(392.0, 0.14, rate), square(330.0, 0.14, rate), square(262.0, 0.3, rate))
            Cue.COIN -> join(square(988.0, 0.06, rate), square(1319.0, 0.2, rate))
        }
    }
}
