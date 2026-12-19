package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class ToneTest {
    @Test
    fun squareWaveHasRightLengthAndQuietEdges() {
        val pcm = Tones.square(freq = 1000.0, seconds = 0.05, rate = 22050)
        assertEquals(1102, pcm.size)
        assertEquals(0, pcm.first().toInt())
        assertTrue(abs(pcm.last().toInt()) < 1000)
        val peak = pcm.maxOf { abs(it.toInt()) }
        assertTrue("audible", peak > 3000)
        assertTrue("not too loud", peak <= (Tones.VOLUME * Short.MAX_VALUE).toInt())
    }

    @Test
    fun sweepFallsInPitch() {
        val pcm = Tones.sweep(from = 800.0, to = 200.0, seconds = 0.4, rate = 22050)
        fun crossings(a: Int, b: Int) = (a + 1 until b).count { (pcm[it - 1] >= 0) != (pcm[it] >= 0) }
        val n = pcm.size
        assertTrue("higher at start", crossings(0, n / 4) > crossings(3 * n / 4, n))
    }
}
