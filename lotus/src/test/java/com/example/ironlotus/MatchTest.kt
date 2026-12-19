package com.example.ironlotus

import com.example.ironlotus.TestKit.hold
import com.example.ironlotus.TestKit.run
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MatchTest {
    @Test
    fun midPunchHitsStandingFoeInRange() {
        val m = TestKit.match(px = 100f, ex = 120f)
        m.run(12, p = Input(punch = true))
        assertTrue(m.enemy.hp < MAX_HP)
        assertTrue(m.events.any { it is Event.Hit && it.attacker === m.player })
        assertEquals(FState.HITSTUN, m.enemy.state)
    }

    @Test
    fun attackHitsOnlyOnce() {
        val m = TestKit.match(px = 100f, ex = 120f)
        m.run(30, p = Input(punch = true))
        assertEquals(1, m.events.count { it is Event.Hit })
    }

    @Test
    fun outOfRangeWhiffs() {
        val m = TestKit.match(px = 60f, ex = 140f)
        m.run(30, p = Input(kick = true))
        assertEquals(MAX_HP, m.enemy.hp)
    }

    @Test
    fun highAttackWhiffsVsCrouch() {
        val m = TestKit.match(px = 100f, ex = 120f)
        m.step(Input(h = 1, punch = true), Input(v = -1))
        m.hold(30, e = Input(v = -1))
        assertEquals(MAX_HP, m.enemy.hp)
    }

    @Test
    fun lowAttackWhiffsVsAirborne() {
        val m = TestKit.match(px = 100f, ex = 122f)
        m.step(Input(v = -1, kick = true), Input(v = 1))
        m.hold(20, p = Input(v = -1))
        assertEquals(MAX_HP, m.enemy.hp)
    }

    @Test
    fun holdingBackBlocks() {
        val m = TestKit.match(px = 100f, ex = 120f)
        // Enemy faces left, so "back" for it is right (+1).
        m.step(Input(punch = true), Input(h = 1))
        m.hold(12, e = Input(h = 1))
        assertEquals(MAX_HP, m.enemy.hp)
        assertTrue(m.events.any { it is Event.Block })
    }

    @Test
    fun standingBlockDoesNotStopLow() {
        val m = TestKit.match(px = 100f, ex = 122f)
        m.step(Input(v = -1, kick = true), Input(h = 1))
        m.hold(20, p = Input(v = -1), e = Input(h = 1))
        assertTrue(m.enemy.hp < MAX_HP)
    }

    @Test
    fun crouchBlockStopsLow() {
        val m = TestKit.match(px = 100f, ex = 122f)
        m.step(Input(v = -1, kick = true), Input(h = 1, v = -1))
        m.hold(20, p = Input(v = -1), e = Input(h = 1, v = -1))
        assertEquals(MAX_HP, m.enemy.hp)
    }

    @Test
    fun walkingBackWithNoAttackJustWalks() {
        val m = TestKit.match(px = 100f, ex = 140f)
        m.hold(10, e = Input(h = 1))
        assertTrue(m.enemy.x > 140f)
        assertEquals(FState.WALK, m.enemy.state)
    }

    @Test
    fun pushboxSeparates() {
        val m = TestKit.match(px = 120f, ex = 121f)
        m.step(Input.NONE, Input.NONE)
        assertTrue(kotlin.math.abs(m.enemy.x - m.player.x) >= PUSH_DIST - 0.01f)
    }

    @Test
    fun staysInWorld() {
        val m = TestKit.match(px = 40f, ex = 200f)
        m.hold(400, p = Input(h = -1), e = Input(h = 1))
        assertTrue(m.player.x >= WALL)
        assertTrue(m.enemy.x <= WORLD_W - WALL)
    }

    @Test
    fun facesOpponentWhenGrounded() {
        val m = TestKit.match(px = 150f, ex = 100f)
        m.step(Input.NONE, Input.NONE)
        assertEquals(-1, m.player.facing)
        assertEquals(1, m.enemy.facing)
    }

    @Test
    fun flyingKickHitsStandingFoe() {
        val m = TestKit.match(px = 80f, ex = 125f)
        m.run(1, p = Input(h = 1, v = 1))
        m.hold(6)
        m.run(25, p = Input(kick = true))
        assertTrue(m.enemy.hp < MAX_HP)
    }

    @Test
    fun knockoutEndsMatch() {
        val m = TestKit.match(px = 100f, ex = 120f)
        m.enemy.hp = 3
        m.run(15, p = Input(punch = true))
        assertEquals(FState.KO, m.enemy.state)
        assertEquals(Winner.PLAYER, m.result)
        assertTrue(m.events.any { it is Event.Ko })
    }

    @Test
    fun noDamageAfterResult() {
        val m = TestKit.match(px = 100f, ex = 120f)
        m.enemy.hp = 3
        m.run(15, p = Input(punch = true))
        val hp = m.player.hp
        m.run(30, e = Input(punch = true))
        assertEquals(hp, m.player.hp)
    }

    @Test
    fun timeOverHigherHealthWins() {
        val m = TestKit.match(px = 60f, ex = 180f)
        m.enemy.hp = 50
        m.timerFrames = 1
        m.step(Input.NONE, Input.NONE)
        assertEquals(Winner.PLAYER, m.result)
    }

    @Test
    fun timeOverTieLoses() {
        val m = TestKit.match(px = 60f, ex = 180f)
        m.timerFrames = 1
        m.step(Input.NONE, Input.NONE)
        assertEquals(Winner.ENEMY, m.result)
    }

    @Test
    fun timerRunsOnlyWhileFighting() {
        val m = TestKit.match(px = 60f, ex = 180f)
        val start = m.timerFrames
        m.hold(10)
        assertEquals(start - 10, m.timerFrames)
        assertNull(m.result)
    }
}
