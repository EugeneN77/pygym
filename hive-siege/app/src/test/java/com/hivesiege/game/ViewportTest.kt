package com.hivesiege.game

import com.hivesiege.game.engine.Config
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ViewportTest {
    @Test
    fun tallPhone_fitsWidth_andLeavesThumbZoneBelow() {
        val v = Viewport(1080, 2400)
        assertEquals(1080f / Config.W, v.scale, 1e-3f)
        assertEquals(0f, v.offsetX, 1e-3f)
        val fieldBottom = v.offsetY + Config.H * v.scale
        assertTrue(v.offsetY >= 0f)
        assertTrue("thumb zone below field", 2400 - fieldBottom > v.offsetY)
    }

    @Test
    fun wideScreen_fitsHeight_andCentres() {
        val v = Viewport(2000, 1000)
        assertEquals(1000f / Config.H, v.scale, 1e-3f)
        assertEquals((2000 - Config.W * v.scale) / 2f, v.offsetX, 1e-3f)
        assertEquals(0f, v.offsetY, 1e-3f)
    }

    @Test
    fun dragDistance_mapsThroughScale() {
        val v = Viewport(1080, 2400)
        assertEquals(100f / v.scale, v.toLogicalDx(100f), 1e-4f)
    }

    @Test
    fun zeroSizedView_doesNotProduceInfinity() {
        val v = Viewport(0, 0)
        assertTrue(v.scale > 0f && v.scale.isFinite())
    }
}
