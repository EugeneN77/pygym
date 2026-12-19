package com.example.ironlotus

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class ToneTest {
    private val rate = 22050

    @Test
    fun squareHasLengthAndVolume() {
        val s = Tones.square(440.0, 0.1, rate)
        assertEquals(2205, s.size)
        val peak = s.maxOf { abs(it.toInt()) }
        assertTrue(peak > 0 && peak <= Tones.VOLUME * Short.MAX_VALUE + 1)
    }

    @Test
    fun noiseIsRepeatableAndBounded() {
        val a = Tones.noise(0.05, rate, 0.02)
        assertArrayEquals(a, Tones.noise(0.05, rate, 0.02))
        assertTrue(a.all { abs(it.toInt()) <= Tones.VOLUME * Short.MAX_VALUE + 1 })
        assertTrue(a.count { it.toInt() != 0 } > a.size / 2)
    }

    @Test
    fun joinAndMix() {
        val a = Tones.square(440.0, 0.05, rate)
        val b = Tones.square(660.0, 0.1, rate)
        assertEquals(a.size + b.size, Tones.join(a, b).size)
        val m = Tones.mix(a, b)
        assertEquals(b.size, m.size)
        assertTrue(m.all { abs(it.toInt()) <= Short.MAX_VALUE })
    }

    @Test
    fun everyCueHasASound() {
        for (c in Cue.entries) assertTrue(c.name, Sounds.pcm(c, rate).size > rate / 50)
    }
}
