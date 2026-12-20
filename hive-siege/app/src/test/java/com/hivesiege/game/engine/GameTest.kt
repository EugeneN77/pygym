package com.hivesiege.game.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class GameTest {
    private val dt = 1f / 60f

    private fun newGame(): Game = Game(Random(7)).also { it.startGame() }

    /** Places a player shot just under the enemy at (row, col) and runs one tick. */
    private fun shootEnemy(g: Game, row: Int, col: Int) {
        val f = g.formation
        g.playerShots.add(Shot(f.x(col), f.y(row) + 7f, 0f, -Config.PLAYER_SHOT_SPEED, ShotKind.PLAYER))
        g.update(dt)
    }

    @Test
    fun scoring_byRow() {
        val expected = intArrayOf(30, 20, 20, 10, 10)
        for (row in 0 until Config.ROWS) {
            val g = newGame()
            val before = g.score
            shootEnemy(g, row, 5)
            assertEquals("row $row", expected[row], g.score - before)
            assertEquals(54, g.formation.aliveCount)
        }
    }

    @Test
    fun singleShot_rule() {
        val g = newGame()
        g.press()
        repeat(10) { g.update(dt) }
        assertEquals(1, g.playerShots.size)
    }

    @Test
    fun barrier_erodes_onHit() {
        val g = newGame()
        val b = g.barriers[0]
        val before = b.solidCount
        g.enemyShots.add(Shot(b.left + Config.BARRIER_W / 2, Config.BARRIER_TOP - 2f, 0f, Config.ENEMY_SHOT_SPEED, ShotKind.ZIGZAG))
        repeat(10) { g.update(dt) }
        assertTrue(b.solidCount < before)
        assertTrue(g.enemyShots.none { it.x == b.left + Config.BARRIER_W / 2 })
    }

    @Test
    fun gameOver_whenFormationReachesBarrierLine() {
        val g = newGame()
        g.formation.originY = Config.INVASION_Y - (Config.ROWS - 1) * Config.CELL_H - Config.ENEMY_H / 2 + 1f
        g.update(dt)
        assertEquals(GameState.GAME_OVER, g.state)
    }

    @Test
    fun extraLife_at1500() {
        val g = newGame()
        g.score = 1490
        val lives = g.lives
        shootEnemy(g, 0, 3)
        assertEquals(1520, g.score)
        assertEquals(lives + 1, g.lives)
    }

    @Test
    fun death_losesLife_and_gameOver_atZero() {
        val g = newGame()
        g.lives = 2
        hitPlayer(g)
        assertEquals(GameState.DYING, g.state)
        assertEquals(1, g.lives)
        repeat((Config.DYING_TIME / dt).toInt() + 2) { g.update(dt) }
        assertEquals(GameState.PLAYING, g.state)
        hitPlayer(g)
        repeat((Config.DYING_TIME / dt).toInt() + 2) { g.update(dt) }
        assertEquals(0, g.lives)
        assertEquals(GameState.GAME_OVER, g.state)
    }

    private fun hitPlayer(g: Game) {
        g.enemyShots.add(Shot(g.player.x, Config.PLAYER_Y - 4f, 0f, Config.ENEMY_SHOT_SPEED, ShotKind.AIMED))
        repeat(6) { g.update(dt) }
    }

    @Test
    fun waveClear_startsNextWaveLower() {
        val g = newGame()
        for (r in 0 until Config.ROWS) for (c in 0 until Config.COLS) g.formation.kill(r, c)
        g.update(dt)
        assertEquals(GameState.WAVE_CLEAR, g.state)
        repeat((Config.WAVE_CLEAR_TIME / dt).toInt() + 2) { g.update(dt) }
        assertEquals(GameState.PLAYING, g.state)
        assertEquals(2, g.wave)
        assertEquals(72f, g.formation.originY, 1e-4f)
    }

    @Test
    fun comet_kill_dropsPickup_and_powerApplies() {
        val g = newGame()
        g.comet = Comet(100f, 1)
        g.playerShots.add(Shot(100f, Config.COMET_Y + 6f, 0f, -Config.PLAYER_SHOT_SPEED, ShotKind.PLAYER))
        val before = g.score
        g.update(dt)
        assertTrue(g.comet == null)
        assertTrue((g.score - before) in Config.COMET_POINTS.toList())
        assertNotNull(g.pickup)

        g.pickup = Pickup(g.player.x, Config.PLAYER_Y, PowerUp.SPREAD)
        g.update(dt)
        assertEquals(PowerUp.SPREAD, g.power)
        g.press()
        g.update(dt)
        assertEquals(3, g.playerShots.size)
    }

    @Test
    fun release_stopsAutoFire() {
        val g = newGame()
        g.press()
        g.release()
        repeat(5) { g.update(dt) }
        assertEquals(0, g.playerShots.size)
    }
}
