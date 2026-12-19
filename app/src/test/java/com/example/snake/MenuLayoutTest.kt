package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MenuLayoutTest {
    private val l = MenuLayout(left = 10f, top = 20f, width = 700f, height = 900f, maxPx = 100f)

    private fun midRow(i: Int) = l.rowTop(i) + l.rowHeight / 2

    @Test
    fun widestRowFitsInsideTheScreen() {
        assertTrue(l.px >= 1f)
        assertTrue(l.rowLeft >= 10f)
        assertTrue(l.rowRight <= 710f)
        assertTrue(l.hintY + 5 * l.px <= 920f)
        assertTrue("hint below last row", l.hintY > l.rowTop(3) + l.rowHeight)
    }

    @Test
    fun tapOnLabelSelectsOnly() {
        assertEquals(MenuHit(MenuRow.EDGES, 0), l.hit(l.rowLeft + 1, midRow(1)))
    }

    @Test
    fun tapOnValueHalvesSteps() {
        assertEquals(MenuHit(MenuRow.SPEED, -1), l.hit(l.valueLeft + 1, midRow(0)))
        assertEquals(MenuHit(MenuRow.CONTROLS, +1), l.hit(l.rowRight - 1, midRow(3)))
    }

    @Test
    fun tapOutsideRowsIsIgnored() {
        assertNull(l.hit(l.rowLeft + 1, l.rowTop(0) - 1))
        assertNull(l.hit(l.rowLeft + 1, l.hintY))
        assertNull(l.hit(l.rowLeft - 1, midRow(0)))
    }

    @Test
    fun smallScreensStillGetOnePixel() {
        assertEquals(1f, MenuLayout(0f, 0f, 30f, 30f, maxPx = 4f).px, 0f)
    }
}
