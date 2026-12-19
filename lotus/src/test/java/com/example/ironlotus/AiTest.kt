package com.example.ironlotus

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class AiTest {
    private val passive = AiProfile(think = 6, aggression = 0f, range = 24f, blockChance = 0f,
        specialChance = 0f, jumpChance = 0f, attackChance = 0f)

    private fun drive(m: Match, ai: Ai, frames: Int, p: (Int) -> Input = { Input.NONE }) {
        repeat(frames) { i -> m.step(p(i), ai.input(m.enemy, m.player, m)) }
    }

    @Test
    fun approachesWhenFar() {
        val m = TestKit.match(px = 40f, ex = 200f)
        drive(m, Ai(passive.copy(aggression = 1f), Random(3)), 120)
        assertTrue(m.enemy.x < 180f)
    }

    @Test
    fun attacksWhenClose() {
        val m = TestKit.match(px = 100f, ex = 122f)
        drive(m, Ai(passive.copy(attackChance = 1f), Random(3)), 200)
        assertTrue(m.player.hp < MAX_HP)
    }

    @Test
    fun alwaysBlockProfileBlocksPunches() {
        val m = TestKit.match(px = 100f, ex = 120f)
        drive(m, Ai(passive.copy(blockChance = 1f), Random(5)), 240) { i -> Input(h = 1, punch = i % 40 == 0) }
        assertEquals(MAX_HP, m.enemy.hp)
        assertTrue(m.events.count { it is Event.Block } >= 3)
    }

    @Test
    fun crouchBlocksLowAttacks() {
        val m = TestKit.match(px = 100f, ex = 120f)
        drive(m, Ai(passive.copy(blockChance = 1f), Random(5)), 60) { i -> Input(v = -1, punch = i == 0) }
        assertEquals(MAX_HP, m.enemy.hp)
        assertEquals(1, m.events.count { it is Event.Block })
    }

    @Test
    fun neverBlockProfileGetsHit() {
        val m = TestKit.match(px = 100f, ex = 120f)
        drive(m, Ai(passive, Random(5)), 30) { i -> Input(punch = i == 0) }
        assertTrue(m.enemy.hp < MAX_HP)
    }

    @Test
    fun releasesButtonsBetweenPresses() {
        val m = TestKit.match(px = 100f, ex = 122f)
        val ai = Ai(Roster.SPARK.ai, Random(9))
        var last = Input.NONE
        repeat(600) {
            val e = ai.input(m.enemy, m.player, m)
            assertFalse(last.punch && e.punch)
            assertFalse(last.kick && e.kick)
            assertFalse(last.special && e.special)
            m.step(Input.NONE, e)
            last = e
        }
    }

    @Test
    fun sameSeedSameInputs() {
        fun record(): List<Input> {
            val m = TestKit.match(px = 60f, ex = 180f, enemy = Roster.MASTER)
            val ai = Ai(Roster.MASTER.ai, Random(42))
            return List(300) { ai.input(m.enemy, m.player, m).also { e -> m.step(Input.NONE, e) } }
        }
        assertEquals(record(), record())
    }

    @Test
    fun everyOpponentUsesItsSpecial() {
        for (spec in Roster.opponents) {
            val m = TestKit.match(px = 60f, ex = 150f, enemy = spec)
            val ai = Ai(spec.ai, Random(11))
            var used = false
            repeat(1200) {
                val e = ai.input(m.enemy, m.player, m)
                m.step(Input.NONE, e)
                if (m.enemy.move?.let { mv -> spec.specials.containsValue(mv) } == true) used = true
                if (m.result != null) return@repeat
            }
            assertTrue("${spec.name} never used a special", used)
        }
    }

    @Test
    fun opponentsBeatAnIdlePlayer() {
        for (spec in Roster.opponents) {
            val m = TestKit.match(px = 60f, ex = 180f, enemy = spec)
            val ai = Ai(spec.ai, Random(7))
            repeat(ROUND_FRAMES) { if (m.result == null) m.step(Input.NONE, ai.input(m.enemy, m.player, m)) }
            assertEquals("${spec.name}", Winner.ENEMY, m.result)
            assertTrue("${spec.name} should win by KO", m.player.hp == 0)
        }
    }

    @Test
    fun harderProfileIsMoreAggressive() {
        val p = Roster.RIVER.ai
        val h = p.harder(1)
        assertTrue(h.think < p.think)
        assertTrue(h.blockChance > p.blockChance)
    }
}
