package com.example.ironlotus

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.hypot

class ControlsTest {
    private val phone = Controls(2400, 1080, 3f)

    private fun inside(c: Controls, k: Circle) =
        k.x - k.r >= 0 && k.y - k.r >= 0 && k.x + k.r <= c.width && k.y + k.r <= c.height

    private fun apart(a: Circle, b: Circle) = hypot(a.x - b.x, a.y - b.y) >= a.r + b.r

    @Test
    fun gameIsIntegerScaledAndCentred() {
        assertEquals(6, phone.scale)
        assertEquals(Box(480f, 60f, 1920f, 1020f), phone.game)
    }

    @Test
    fun controlsFitOnCommonScreens() {
        for ((w, h, d) in listOf(Triple(2400, 1080, 3f), Triple(1920, 1080, 2.6f), Triple(2048, 1536, 2f), Triple(1280, 800, 1.5f), Triple(3200, 1440, 4f))) {
            val c = Controls(w, h, d)
            for (k in listOf(c.pad, c.punch, c.kick)) assertTrue("$w x $h $k", inside(c, k))
            assertTrue(apart(c.pad, c.punch) && apart(c.pad, c.kick))
            assertTrue(apart(c.punch, c.kick))
            assertTrue(c.punch.x > w / 2 && c.kick.x > w / 2 && c.pad.x < w / 2)
        }
    }

    @Test
    fun stickReadsEightWays() {
        val p = phone.pad
        val r = p.r * 0.8f
        fun at(dx: Float, dy: Float) = phone.read(listOf(Pt(p.x + dx, p.y + dy)))
        assertEquals(Input(h = 1), at(r, 0f))
        assertEquals(Input(h = -1), at(-r, 0f))
        assertEquals(Input(v = 1), at(0f, -r))
        assertEquals(Input(v = -1), at(0f, r))
        assertEquals(Input(h = 1, v = 1), at(r * 0.7f, -r * 0.7f))
        assertEquals(Input(h = -1, v = -1), at(-r * 0.7f, r * 0.7f))
        assertEquals(Input.NONE, at(p.r * 0.1f, -p.r * 0.1f))
    }

    @Test
    fun stickWorksAnywhereOnTheLeft() {
        assertEquals(Input(h = -1, v = 1), phone.read(listOf(Pt(10f, phone.pad.y - (phone.pad.x - 10f)))))
    }

    @Test
    fun buttonsPress() {
        assertEquals(Input(punch = true), phone.read(listOf(Pt(phone.punch.x, phone.punch.y))))
        assertEquals(Input(kick = true), phone.read(listOf(Pt(phone.kick.x, phone.kick.y))))
        assertEquals(Input.NONE, phone.read(listOf(Pt(phone.width - 2f, 2f))))
    }

    @Test
    fun stickAndButtonTogether() {
        val p = phone.pad
        val i = phone.read(listOf(Pt(p.x + p.r, p.y), Pt(phone.kick.x, phone.kick.y)))
        assertEquals(Input(h = 1, kick = true), i)
    }

    @Test
    fun anyTouchCountsAsTap() {
        assertTrue(phone.tapped(listOf(Pt(1200f, 500f))))
        assertTrue(!phone.tapped(emptyList()))
    }

    @Test
    fun wideScreensKeepControlsOffTheGame() {
        for ((w, h, d) in listOf(Triple(2673, 1233, 3f), Triple(2400, 1080, 3f))) {
            val c = Controls(w, h, d)
            assertTrue(c.pad.x + c.pad.r <= c.game.left)
            assertTrue(c.punch.x - c.punch.r >= c.game.right)
        }
    }
}
