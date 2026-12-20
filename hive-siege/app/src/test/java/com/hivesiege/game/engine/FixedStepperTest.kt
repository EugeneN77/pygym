package com.hivesiege.game.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FixedStepperTest {
    @Test
    fun fixedStepper_clampsLongGap() {
        val s = FixedStepper()
        var ticks = 0
        s.advance(5f) { ticks++ }
        assertTrue("ticks=$ticks", ticks <= 6)
        ticks = 0
        s.advance(1f / 60f) { ticks++ }
        assertTrue("no backlog after a long gap, ticks=$ticks", ticks <= 1)
    }

    @Test
    fun fixedStepper_runsOneTickPerStep() {
        val s = FixedStepper()
        var ticks = 0
        repeat(60) { s.advance(1f / 60f) { ticks++ } }
        assertEquals(60f, ticks.toFloat(), 1f)
    }
}
