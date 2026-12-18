package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ThumbTrailTest {
    private val trail = ThumbTrail(maxAgeMs = 200)

    @Test
    fun keepsRecentPoints() {
        trail.add(1f, 1f, 0)
        trail.add(2f, 2f, 100)
        assertEquals(listOf(1f, 2f), trail.points(now = 150).map { it.x })
    }

    @Test
    fun emptyAfterMaxAge() {
        trail.add(1f, 1f, 0)
        trail.add(2f, 2f, 50)
        assertFalse(trail.isEmpty(now = 200))
        assertTrue(trail.isEmpty(now = 250))
        assertTrue(trail.points(now = 250).isEmpty())
    }

    @Test
    fun ageFractionGrows() {
        trail.add(1f, 1f, 0)
        assertEquals(0.5f, trail.points(now = 100).single().age, 0.001f)
    }
}
