package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SwipeTrackerTest {
    private val t = SwipeTracker(threshold = 10f)

    @Test
    fun smallMoveIsNotATurn() {
        t.down(0f, 0f)
        assertNull(t.move(6f, 3f))
    }

    @Test
    fun pastThresholdTurns() {
        t.down(0f, 0f)
        assertEquals(Dir.RIGHT, t.move(10f, 0f))
        t.down(0f, 0f)
        assertEquals(Dir.UP, t.move(0f, -12f))
    }

    @Test
    fun reanchorsToChainTurns() {
        t.down(0f, 0f)
        assertEquals(Dir.RIGHT, t.move(12f, 0f))
        assertNull(t.move(15f, 4f))           // only 3/4 from new anchor (12,0)
        assertEquals(Dir.DOWN, t.move(13f, 12f))
        assertEquals(Dir.LEFT, t.move(0f, 13f))
    }

    @Test
    fun dominantAxisWins() {
        t.down(0f, 0f)
        assertEquals(Dir.RIGHT, t.move(9f, -7f).let { it ?: t.move(11f, -8f) })
    }

    @Test
    fun tapIsDetected() {
        t.down(5f, 5f)
        t.move(7f, 6f)
        assertTrue(t.up())
    }

    @Test
    fun upAfterSwipeIsNotATap() {
        t.down(0f, 0f)
        t.move(20f, 0f)
        t.move(20f, 1f)
        assertFalse(t.up())
    }
}
