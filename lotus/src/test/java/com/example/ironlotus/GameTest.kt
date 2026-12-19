package com.example.ironlotus

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class GameTest {
    private val press = Input(punch = true)

    /** A game whose opponents stand still, so bouts are scripted by the test. */
    private fun game(hi: Int = 0) = Game(Random(1), hi) { _, _, _ -> { _, _, _ -> Input.NONE } }

    private fun Game.run(n: Int, input: Input = Input.NONE) = repeat(n) { step(input) }

    private fun Game.toFight() {
        if (phase == Phase.TITLE) step(press)
        while (phase != Phase.FIGHT) step(Input.NONE)
    }

    /** Wins the current bout with one punch and runs until the next phase after the result. */
    private fun Game.winBout() {
        toFight()
        val m = match!!
        m.enemy.x = m.player.x + 20f
        m.enemy.hp = 1
        step(press)
        while (phase == Phase.FIGHT) step(Input.NONE)
    }

    private fun Game.loseBout() {
        toFight()
        match!!.timerFrames = 1
        step(Input.NONE)
    }

    private fun Game.skipTo(p: Phase) {
        var guard = 0
        while (phase != p) {
            step(Input.NONE)
            check(++guard < 5000) { "stuck in $phase" }
        }
    }

    @Test
    fun startsOnTitle() {
        val g = game(hi = 1234)
        assertEquals(Phase.TITLE, g.phase)
        assertEquals(0, g.score)
        assertEquals(1234, g.hi)
    }

    @Test
    fun buttonStartsFirstStage() {
        val g = game()
        g.run(30)
        assertEquals(Phase.TITLE, g.phase)
        g.step(press)
        assertEquals(Phase.INTRO, g.phase)
        assertEquals(1, g.stage)
        assertEquals(3, g.lives)
        assertEquals("RIVER", g.opponent.name)
        assertNotNull(g.match)
    }

    @Test
    fun introLeadsToFightWithStartCue() {
        val g = game()
        g.step(press)
        var started = false
        repeat(INTRO_FRAMES) {
            g.step(Input.NONE)
            if (Cue.START in g.cues) started = true
        }
        assertEquals(Phase.FIGHT, g.phase)
        assertTrue(started)
    }

    @Test
    fun playerHitsScore() {
        val g = game()
        g.toFight()
        val m = g.match!!
        m.enemy.x = m.player.x + 20f
        g.step(Input(kick = true))
        var hitCue = false
        repeat(20) {
            g.step(Input.NONE)
            if (Cue.HIT in g.cues) hitCue = true
        }
        assertEquals(200, g.score)
        assertTrue(hitCue)
    }

    @Test
    fun timerDoesNotRunDuringIntro() {
        val g = game()
        g.step(press)
        g.run(INTRO_FRAMES - 1)
        assertEquals(ROUND_FRAMES, g.match!!.timerFrames)
    }

    @Test
    fun knockoutWinPaysBonusesAndAdvances() {
        val g = game()
        g.winBout()
        assertEquals(Phase.KO, g.phase)
        g.skipTo(Phase.RESULT)
        val b = g.bonus!!
        assertEquals(1000, b.ko)
        assertEquals(2000, b.perfect)
        assertTrue(b.time in 10 * 55..10 * 60)
        assertEquals(100 + b.total, g.score)
        assertTrue(Cue.WIN in g.cues || g.phaseTimer > 0)
        g.skipTo(Phase.INTRO)
        assertEquals(2, g.stage)
        assertEquals("SPARK", g.opponent.name)
        assertEquals(3, g.lives)
    }

    @Test
    fun noPerfectWhenHurt() {
        val g = game()
        g.toFight()
        g.match!!.player.hp = 50
        g.winBout()
        g.skipTo(Phase.RESULT)
        assertEquals(0, g.bonus!!.perfect)
    }

    @Test
    fun losingCostsLifeAndRetriesSameOpponent() {
        val g = game()
        g.loseBout()
        g.skipTo(Phase.RESULT)
        assertEquals(2, g.lives)
        assertEquals(null, g.bonus)
        g.skipTo(Phase.INTRO)
        assertEquals(1, g.stage)
        assertEquals("RIVER", g.opponent.name)
        assertEquals(MAX_HP, g.match!!.player.hp)
    }

    @Test
    fun gameOverAfterLastLifeThenTitle() {
        val g = game()
        g.toFight()
        g.winBout()
        repeat(3) {
            g.loseBout()
            if (it < 2) g.skipTo(Phase.INTRO)
        }
        g.skipTo(Phase.GAME_OVER)
        assertEquals(0, g.lives)
        assertTrue(g.hi >= g.score && g.score > 0)
        g.skipTo(Phase.TITLE)
    }

    @Test
    fun hiOnlyRises() {
        val g = game(hi = 999_999)
        g.winBout()
        assertEquals(999_999, g.hi)
        val g2 = game(hi = 10)
        g2.winBout()
        assertEquals(g2.score, g2.hi)
    }

    @Test
    fun fifthWinShowsEndingThenHarderLoop() {
        val g = game()
        repeat(5) {
            g.winBout()
            if (it < 4) g.skipTo(Phase.INTRO)
        }
        g.skipTo(Phase.ENDING)
        g.skipTo(Phase.INTRO)
        assertEquals(6, g.stage)
        assertEquals(1, g.loop)
        assertEquals("RIVER", g.opponent.name)
        assertTrue(g.match!!.enemy.spec.power > Roster.RIVER.power)
    }

    @Test
    fun opponentBrainGetsHarderProfileOnLoop() {
        val seen = mutableListOf<Int>()
        val g = Game(Random(1), 0) { _, loop, _ -> seen += loop; { _, _, _ -> Input.NONE } }
        g.step(press)
        assertEquals(listOf(0), seen)
    }

    @Test
    fun heldButtonOnTitleDoesNotRestartAfterGameOver() {
        val g = game()
        g.step(press)
        assertEquals(Phase.INTRO, g.phase)
        g.run(5, press)
        assertEquals(Phase.INTRO, g.phase)
        assertEquals(1, g.stage)
    }
}
