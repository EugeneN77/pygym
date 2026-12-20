package com.hivesiege.game.engine

import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class SoakTest {
    @Test
    fun randomPlay_runsTwentyMinutes_withoutCrash_andStaysInBounds() {
        for (seed in 1..5) {
            val input = Random(seed * 31)
            val g = Game(Random(seed))
            g.press()
            var maxWave = 1
            repeat(60 * 60 * 20) {
                if (input.nextFloat() < 0.02f) g.release() else if (input.nextFloat() < 0.05f) g.press()
                // Half the seeds wander randomly; the rest chase the nearest drone column like a player would.
                val target = (0 until Config.COLS).filter { g.formation.lowestInColumn(it) >= 0 }
                    .minByOrNull { kotlin.math.abs(g.formation.x(it) - g.player.x) }
                if (seed % 2 == 0 || target == null) g.moveBy((input.nextFloat() - 0.5f) * 8f)
                else g.moveBy((g.formation.x(target) - g.player.x).coerceIn(-2f, 2f))
                g.update(1f / 60f)
                g.drainEvents()
                assertTrue(g.player.x in 0f..Config.W)
                assertTrue(g.enemyShots.size <= Config.MAX_ENEMY_SHOTS)
                assertTrue(g.lives >= 0)
                maxWave = maxOf(maxWave, g.wave)
            }
            println("seed $seed: score=${g.score} wave=$maxWave state=${g.state}")
        }
    }
}
