package com.example.ironlotus

import com.example.ironlotus.TestKit.hold
import com.example.ironlotus.TestKit.run
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SpecialsTest {
    private val special = Input(special = true)
    private val specialLow = Input(v = -1, special = true)

    @Test
    fun rosterHasFiveDistinctOpponents() {
        val names = Roster.opponents.map { it.name }
        assertEquals(listOf("RIVER", "SPARK", "TETSU", "HOLLOW", "MASTER"), names)
        assertTrue(Roster.opponents.all { it.specials.isNotEmpty() })
    }

    @Test
    fun parryCountersMidPunch() {
        val m = TestKit.match(px = 100f, ex = 120f, enemy = Roster.RIVER)
        m.step(Input.NONE, special)
        m.run(20, p = Input(punch = true))
        assertEquals(MAX_HP, m.enemy.hp)
        assertTrue(m.player.hp < MAX_HP)
        assertTrue(m.events.any { it is Event.Hit && it.attacker === m.enemy })
    }

    @Test
    fun sweepBeatsParry() {
        val m = TestKit.match(px = 100f, ex = 122f, enemy = Roster.RIVER)
        m.step(Input.NONE, special)
        m.run(20, p = Input(v = -1, kick = true))
        assertTrue(m.enemy.hp < MAX_HP)
        assertEquals(MAX_HP, m.player.hp)
    }

    @Test
    fun flyingKneeLeapsForwardAndHits() {
        val m = TestKit.match(px = 60f, ex = 120f, enemy = Roster.SPARK)
        m.run(1, e = special)
        assertTrue(m.enemy.airborne)
        m.hold(40)
        assertTrue(m.player.hp < MAX_HP)
    }

    @Test
    fun clawsReachFurther() {
        val kai = Roster.KAI.moveFor(Btn.PUNCH, Stick.NEUTRAL)!!.reach
        val tetsu = Roster.TETSU.moveFor(Btn.PUNCH, Stick.NEUTRAL)!!.reach
        assertTrue(tetsu > kai)
    }

    @Test
    fun clawLungeCoversDistance() {
        val m = TestKit.match(px = 60f, ex = 115f, enemy = Roster.TETSU)
        m.run(40, e = special)
        assertTrue(m.player.hp < MAX_HP)
    }

    @Test
    fun projectileHitsOnce() {
        val m = TestKit.match(px = 60f, ex = 170f, enemy = Roster.HOLLOW)
        m.run(1, e = special)
        assertEquals(0, m.projectiles.size)
        m.hold(14)
        assertEquals(1, m.projectiles.size)
        m.hold(80)
        assertEquals(1, m.events.count { it is Event.Hit })
        assertTrue(m.player.hp < MAX_HP)
        assertEquals(0, m.projectiles.size)
    }

    @Test
    fun jumpOverProjectile() {
        val m = TestKit.match(px = 60f, ex = 170f, enemy = Roster.HOLLOW)
        m.run(1, e = specialLow)
        var jumped = false
        repeat(150) {
            val near = m.projectiles.any { kotlin.math.abs(it.x - m.player.x) < 22f }
            if (near && !jumped) {
                jumped = true
                m.run(1, p = Input(v = 1))
            } else {
                m.step(Input.NONE, Input.NONE)
            }
        }
        assertTrue(jumped)
        assertEquals(MAX_HP, m.player.hp)
        assertEquals(0, m.projectiles.size)
    }

    @Test
    fun crouchUnderHighChi() {
        val m = TestKit.match(px = 60f, ex = 170f, enemy = Roster.MASTER)
        m.step(Input(v = -1), special)
        m.hold(120, p = Input(v = -1))
        assertEquals(MAX_HP, m.player.hp)
    }

    @Test
    fun lowChiHitsCrouchingButNotStandingGuardBlocks() {
        val m = TestKit.match(px = 60f, ex = 170f, enemy = Roster.MASTER)
        m.step(Input(v = -1), specialLow)
        m.hold(120, p = Input(v = -1))
        assertTrue(m.player.hp < MAX_HP)
    }

    @Test
    fun standingGuardBlocksHighProjectile() {
        val m = TestKit.match(px = 60f, ex = 170f, enemy = Roster.HOLLOW)
        m.step(Input(h = -1), special)
        m.hold(120, p = Input(h = -1))
        assertEquals(MAX_HP, m.player.hp)
        assertTrue(m.events.any { it is Event.Block })
    }

    @Test
    fun teleportLandsBehind() {
        val m = TestKit.match(px = 100f, ex = 180f, enemy = Roster.MASTER)
        m.run(40, e = Input(h = -1, special = true))
        assertTrue(m.enemy.x < m.player.x)
        assertEquals(1, m.enemy.facing)
    }

    @Test
    fun cannotBeHitWhileVanishing() {
        val m = TestKit.match(px = 100f, ex = 118f, enemy = Roster.MASTER)
        m.step(Input.NONE, Input(h = -1, special = true))
        assertTrue(m.enemy.invulnerable)
        assertFalse(m.player.invulnerable)
    }
}
