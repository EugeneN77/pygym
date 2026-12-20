package com.hivesiege.game

import com.hivesiege.game.engine.GameEvent
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/** Generates every sound effect from code: no audio assets. */
object Synth {
    const val RATE = 22050

    fun wav(samples: ShortArray, rate: Int = RATE): ByteArray {
        val dataSize = samples.size * 2
        val out = ByteArray(44 + dataSize)
        fun putStr(at: Int, s: String) = s.forEachIndexed { i, ch -> out[at + i] = ch.code.toByte() }
        fun putInt(at: Int, v: Int) { for (i in 0..3) out[at + i] = (v shr (8 * i)).toByte() }
        fun putShort(at: Int, v: Int) { out[at] = v.toByte(); out[at + 1] = (v shr 8).toByte() }
        putStr(0, "RIFF"); putInt(4, 36 + dataSize); putStr(8, "WAVE")
        putStr(12, "fmt "); putInt(16, 16); putShort(20, 1); putShort(22, 1)
        putInt(24, rate); putInt(28, rate * 2); putShort(32, 2); putShort(34, 16)
        putStr(36, "data"); putInt(40, dataSize)
        for (i in samples.indices) putShort(44 + i * 2, samples[i].toInt())
        return out
    }

    fun sound(event: GameEvent): ShortArray = when (event) {
        GameEvent.SHOOT -> sweep(1400.0, 380.0, 0.09, 0.22, Wave.SQUARE)
        GameEvent.ENEMY_KILLED -> noise(0.16, 0.45, seed = 1, smooth = 3)
        GameEvent.PLAYER_HIT -> mix(noise(0.7, 0.5, seed = 2, smooth = 6), sweep(320.0, 50.0, 0.7, 0.35, Wave.TRIANGLE))
        GameEvent.COMET_APPEAR -> concat(sweep(500.0, 1300.0, 0.14, 0.25, Wave.SINE), sweep(500.0, 1300.0, 0.14, 0.25, Wave.SINE))
        GameEvent.COMET_KILLED -> concat(notes(doubleArrayOf(880.0, 1320.0, 1760.0), 0.06, 0.35), noise(0.2, 0.3, seed = 3, smooth = 2))
        GameEvent.POWER_UP -> notes(doubleArrayOf(523.0, 659.0, 784.0, 1047.0, 1319.0), 0.055, 0.35)
        GameEvent.MARCH_A -> tone(130.0, 0.08, 0.55, Wave.TRIANGLE)
        GameEvent.MARCH_B -> tone(98.0, 0.08, 0.55, Wave.TRIANGLE)
        GameEvent.WAVE_CLEAR -> notes(doubleArrayOf(392.0, 523.0, 659.0, 784.0, 1047.0), 0.09, 0.35)
        GameEvent.GAME_OVER -> notes(doubleArrayOf(392.0, 330.0, 262.0, 196.0), 0.16, 0.4)
        GameEvent.EXTRA_LIFE -> notes(doubleArrayOf(1047.0, 1568.0, 1047.0, 1568.0), 0.06, 0.3)
        GameEvent.BARRIER_HIT -> noise(0.05, 0.25, seed = 4, smooth = 1)
    }

    private enum class Wave { SINE, SQUARE, TRIANGLE }

    private fun osc(w: Wave, phase: Double): Double {
        val p = phase - kotlin.math.floor(phase)
        return when (w) {
            Wave.SINE -> sin(2 * PI * p)
            Wave.SQUARE -> if (p < 0.5) 1.0 else -1.0
            Wave.TRIANGLE -> 4 * kotlin.math.abs(p - 0.5) - 1
        }
    }

    private fun env(i: Int, n: Int): Double {
        val attack = (RATE * 0.004).toInt().coerceAtLeast(1)
        val a = if (i < attack) i / attack.toDouble() else 1.0
        return a * exp(-3.0 * i / n)
    }

    private fun toShort(v: Double): Short = (v.coerceIn(-1.0, 1.0) * 32767).toInt().toShort()

    private fun sweep(f0: Double, f1: Double, secs: Double, vol: Double, w: Wave): ShortArray {
        val n = (RATE * secs).toInt()
        var phase = 0.0
        return ShortArray(n) { i ->
            val f = f0 + (f1 - f0) * i / n
            phase += f / RATE
            toShort(osc(w, phase) * vol * env(i, n))
        }
    }

    private fun tone(f: Double, secs: Double, vol: Double, w: Wave) = sweep(f, f, secs, vol, w)

    private fun notes(freqs: DoubleArray, each: Double, vol: Double): ShortArray =
        concat(*freqs.map { tone(it, each, vol, Wave.SQUARE) }.toTypedArray())

    private fun noise(secs: Double, vol: Double, seed: Int, smooth: Int): ShortArray {
        val n = (RATE * secs).toInt()
        val rng = Random(seed)
        var acc = 0.0
        return ShortArray(n) { i ->
            val x = rng.nextDouble(-1.0, 1.0)
            acc += (x - acc) / smooth
            toShort(acc * vol * 1.6 * env(i, n))
        }
    }

    private fun concat(vararg parts: ShortArray): ShortArray {
        val out = ShortArray(parts.sumOf { it.size })
        var at = 0
        for (p in parts) { p.copyInto(out, at); at += p.size }
        return out
    }

    private fun mix(a: ShortArray, b: ShortArray): ShortArray {
        val n = maxOf(a.size, b.size)
        return ShortArray(n) { i ->
            val s = (if (i < a.size) a[i].toInt() else 0) + (if (i < b.size) b[i].toInt() else 0)
            s.coerceIn(-32767, 32767).toShort()
        }
    }
}
