package com.example.snake

import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.sin

/** Generates the short retro sounds as 16-bit mono PCM. */
object Tones {
    const val VOLUME = 0.18f
    private const val EDGE_S = 0.004

    fun square(freq: Double, seconds: Double, rate: Int): ShortArray =
        render(seconds, rate) { freq }

    /** Square wave whose pitch glides exponentially from [from] to [to]. */
    fun sweep(from: Double, to: Double, seconds: Double, rate: Int): ShortArray =
        render(seconds, rate) { t -> from * exp(ln(to / from) * t / seconds) }

    private inline fun render(seconds: Double, rate: Int, freqAt: (Double) -> Double): ShortArray {
        val n = (seconds * rate).toInt()
        val out = ShortArray(n)
        var phase = 0.0
        val peak = VOLUME * Short.MAX_VALUE
        for (i in 0 until n) {
            val t = i.toDouble() / rate
            phase += 2 * PI * freqAt(t) / rate
            // Short fade in/out avoids clicks.
            val env = min(1.0, min(t / EDGE_S, (seconds - t) / EDGE_S)).coerceAtLeast(0.0)
            val v = if (sin(phase) >= 0) 1.0 else -1.0
            out[i] = (v * env * peak).toInt().toShort()
        }
        return out
    }
}
