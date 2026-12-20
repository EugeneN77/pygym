package com.hivesiege.game.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class BarrierTest {
    @Test
    fun barrier_damage_removesCells_and_repairRestores() {
        val b = Barrier(10f, Config.BARRIER_TOP)
        val full = b.solidCount
        assertTrue(full > 0)
        b.damage(b.left + Config.BARRIER_W / 2, b.top + 1f, Random(1))
        assertTrue(b.solidCount < full)
        b.repair()
        assertEquals(full, b.solidCount)
    }

    @Test
    fun barrier_firstHit_findsTopCell_alongPath() {
        val b = Barrier(10f, Config.BARRIER_TOP)
        val cx = b.left + Config.BARRIER_W / 2
        val hit = b.firstHit(cx, b.top - 3f, b.top + 3f)
        assertTrue(hit != null)
        assertTrue(hit!! >= b.top && hit <= b.top + 3f)
    }
}
