package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class KeypadHitTest {
    private fun key(dx: Float, dy: Float) = KeypadView.keyAt(dx, dy, centerRadius = 10f)

    @Test
    fun centreIsTheActionKey() {
        assertNull(key(0f, 0f))
        assertNull(key(6f, -6f))
    }

    @Test
    fun arrowsByDirectionFromCentre() {
        assertEquals(Dir.UP, key(0f, -50f))
        assertEquals(Dir.DOWN, key(0f, 50f))
        assertEquals(Dir.LEFT, key(-50f, 0f))
        assertEquals(Dir.RIGHT, key(50f, 0f))
    }

    @Test
    fun diagonalPressGoesToDominantAxis() {
        assertEquals(Dir.RIGHT, key(40f, -30f))
        assertEquals(Dir.UP, key(30f, -40f))
    }
}
