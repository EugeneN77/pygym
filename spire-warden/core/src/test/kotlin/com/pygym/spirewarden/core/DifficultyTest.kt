package com.pygym.spirewarden.core

import org.junit.Assert.assertTrue
import org.junit.Test

/** Plays full games with the autopilots and reports how long they survive on each difficulty. */
class DifficultyTest {
    data class Result(val seconds: Float, val score: Int, val wave: Int, val ember: Int = 0, val body: Int = 0)

    fun playOne(seed: Long, skilled: Boolean, level: Difficulty, maxSeconds: Float = 1800f): Result {
        val g = Game(FakeHost(level), seed)
        g.setViewHeight(720f)
        g.startGame()
        val step: () -> Unit = if (skilled) SkilledBot(g)::step else Bot(g)::step
        var t = 0f
        while (g.phase != Phase.GAME_OVER && t < maxSeconds) {
            step()
            g.update(1f / 60f)
            t += 1f / 60f
        }
        return Result(t, g.score, g.wave, g.deathsByEmber, g.deathsByBody)
    }

    private fun survey(skilled: Boolean, level: Difficulty, seeds: LongRange = 1L..40L) =
        seeds.map { playOne(it, skilled, level) }

    /**
     * The skilled autopilot stands in for a good player. EASY is the original tuning (~167 s);
     * NORMAL should be about 2x and HARD about 4x harder by mean survival time.
     */
    @Test(timeout = 300_000)
    fun difficultiesAreSpacedByMeanSurvival() {
        val means = HashMap<Difficulty, Double>()
        for (level in Difficulty.entries) {
            print("basic  ", level, survey(false, level))
            val r = survey(true, level)
            print("skilled", level, r)
            means[level] = r.map { it.seconds }.average()
        }
        val easy = means.getValue(Difficulty.EASY)
        val normal = means.getValue(Difficulty.NORMAL)
        val hard = means.getValue(Difficulty.HARD)
        assertTrue("EASY mean $easy s, expected 130-210 s", easy in 130.0..210.0)
        assertTrue("NORMAL is ${easy / normal}x harder than EASY, expected 1.6-2.5x", easy / normal in 1.6..2.5)
        assertTrue("HARD is ${easy / hard}x harder than EASY, expected 3.3-4.8x", easy / hard in 3.3..4.8)
    }

    private fun print(bot: String, level: Difficulty, r: List<Result>) {
        val sorted = r.map { it.seconds }.sorted()
        println("DIFFICULTY %-6s %s mean=%.1fs median=%.1fs max=%.0fs score=%.0f wave=%.2f ember=%d body=%d".format(
            level.label, bot, r.map { it.seconds }.average(), sorted[sorted.size / 2], sorted.last(),
            r.map { it.score }.average(), r.map { it.wave }.average(), r.sumOf { it.ember }, r.sumOf { it.body }))
    }
}
