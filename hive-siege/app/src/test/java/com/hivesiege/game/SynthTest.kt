package com.hivesiege.game

import com.hivesiege.game.engine.GameEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SynthTest {
    @Test
    fun wav_hasValidHeader() {
        val bytes = Synth.wav(ShortArray(100))
        assertEquals(44 + 200, bytes.size)
        assertEquals("RIFF", String(bytes, 0, 4))
        assertEquals("WAVE", String(bytes, 8, 4))
        assertEquals("data", String(bytes, 36, 4))
        val dataSize = (bytes[40].toInt() and 0xFF) or ((bytes[41].toInt() and 0xFF) shl 8)
        assertEquals(200, dataSize)
    }

    @Test
    fun everyEvent_hasAShortAudibleSound() {
        for (e in GameEvent.entries) {
            val s = Synth.sound(e)
            assertTrue("$e empty", s.isNotEmpty())
            assertTrue("$e too long", s.size < Synth.RATE * 1.2)
            assertTrue("$e silent", s.any { kotlin.math.abs(it.toInt()) > 500 })
        }
    }
}
