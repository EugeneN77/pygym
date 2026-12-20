package com.pygym.spirewarden.core

import org.junit.Assert.assertTrue
import org.junit.Test

/** Plays full games with the autopilot and reports how long it survives. */
class DifficultyTest {
    data class Result(val seconds: Float, val score: Int, val wave: Int, val ember: Int = 0, val body: Int = 0)

    fun playOne(seed: Long, skilled: Boolean, maxSeconds: Float = 1800f): Result {
        val g = Game(FakeHost(), seed)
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

    fun survey(skilled: Boolean, seeds: LongRange = 1L..40L): List<Result> = seeds.map { playOne(it, skilled) }

    /**
     * Before the difficulty pass the skilled autopilot survived 167 s on average; the target was
     * 4x harder (~42 s). Keeps the tuning from drifting back.
     */
    @Test(timeout = 120_000)
    fun skilledPlayerSurvivesAboutAQuarterAsLong() {
        print(false, survey(false))
        val r = survey(true)
        print(true, r)
        val mean = r.map { it.seconds }.average()
        assertTrue("skilled mean survival $mean s, expected 35-50 s", mean in 35.0..50.0)
    }

    private fun print(skilled: Boolean, r: List<Result>) {
        val sorted = r.map { it.seconds }.sorted()
        println("DIFFICULTY ${if (skilled) "skilled" else "basic  "} mean=%.1fs median=%.1fs max=%.0fs score=%.0f wave=%.2f deathsPerMin=%.2f ember=%d body=%d".format(
            r.map { it.seconds }.average(), sorted[sorted.size / 2], sorted.last(),
            r.map { it.score }.average(), r.map { it.wave }.average(),
            3 * 60.0 / r.map { it.seconds }.average(), r.sumOf { it.ember }, r.sumOf { it.body }))
    }
}
