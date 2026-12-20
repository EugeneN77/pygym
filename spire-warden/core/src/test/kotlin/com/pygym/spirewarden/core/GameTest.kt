package com.pygym.spirewarden.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.awt.image.BufferedImage
import java.io.File
import javax.imageio.ImageIO
import kotlin.math.abs
import kotlin.random.Random

class FakeHost(private val level: Difficulty = Difficulty.NORMAL) : Host {
    var saved = 0
    val best = HashMap<Difficulty, Int>()
    var savedDifficulty: Difficulty? = null
    val sounds = ArrayList<Sound>()
    override fun playSound(sound: Sound) { sounds.add(sound) }
    override fun loadHighScore(difficulty: Difficulty) = best[difficulty] ?: 0
    override fun saveHighScore(difficulty: Difficulty, score: Int) { saved = score; best[difficulty] = score }
    override fun loadDifficulty() = level
    override fun saveDifficulty(difficulty: Difficulty) { savedDifficulty = difficulty }
}

/** Simple autopilot: chases the nearest gargoyle's column, dodges embers, always casts. */
class Bot(private val g: Game) {
    private var left = false
    private var right = false

    fun step() {
        if (g.phase != Phase.PLAYING) return
        g.keyDown(Key.FIRE)
        val px = g.playerX
        val threat = g.embers.firstOrNull { abs(it.x - px) < 16f && it.y > g.playerY - 120f && it.y < g.playerY }
        val target = if (threat != null) {
            if (threat.x > px) px - 40f else px + 40f
        } else {
            val diver = g.enemies.filter { it.diving && it.y < g.playerY - 60f }.maxByOrNull { it.y }
            (diver ?: g.enemies.filter { it.alive }.minByOrNull { abs(it.x - px) })?.x ?: px
        }
        set(target < px - 3f, target > px + 3f)
    }

    private fun set(l: Boolean, r: Boolean) {
        if (l != left) { if (l) g.keyDown(Key.LEFT) else g.keyUp(Key.LEFT); left = l }
        if (r != right) { if (r) g.keyDown(Key.RIGHT) else g.keyUp(Key.RIGHT); right = r }
    }
}

/**
 * Skilled autopilot, a stand-in for a good player: predicts where each ember and diver will
 * cross the warden's row, picks the safest reachable spot, and leads its shots.
 */
class SkilledBot(private val g: Game) {
    private var left = false
    private var right = false

    private fun danger(cx: Float): Float {
        var d = 0f
        val py = g.playerY
        for (b in g.embers) {
            if (b.vy <= 0f) continue
            val t = (py - b.y) / b.vy
            if (t < -0.05f || t > 1.2f) continue
            val xAt = b.x + b.vx * t
            val dx = (xAt - cx) / 13f
            d += kotlin.math.exp(-dx * dx) * (1.5f / (t + 0.15f))
        }
        for (e in g.enemies) {
            if (!e.diving || e.y < py - 220f || e.y > py + 20f) continue
            val vy = maxOf(e.vy, 60f)
            val t = ((py - e.y) / vy).coerceAtLeast(0f)
            val xAt = e.x + e.vx * minOf(t, 0.6f)
            val dx = (xAt - cx) / 26f
            d += kotlin.math.exp(-dx * dx) * (2.5f / (t + 0.2f))
        }
        return d
    }

    private fun aimX(): Float? {
        val px = g.playerX
        val boltY = g.playerY - 30f
        // Prefer divers in front of us, then the closest perched column.
        val diver = g.enemies.filter { it.diving && it.y < g.playerY - 90f && it.y > 0f }.maxByOrNull { it.y }
        if (diver != null) {
            val t = (boltY - diver.y) / Game.BOLT_SPEED
            return diver.x + diver.vx * t
        }
        return g.enemies.filter { it.alive }.minByOrNull { abs(it.x - px) }?.x
    }

    fun step() {
        if (g.phase != Phase.PLAYING) return
        g.keyDown(Key.FIRE)
        val px = g.playerX
        val aim = aimX() ?: px
        var best = px
        var bestCost = Float.MAX_VALUE
        var cx = px - 70f
        while (cx <= px + 70f) {
            if (cx in 14f..(Game.W - 14f)) {
                val cost = danger(cx) * 10f + abs(cx - aim) * 0.02f + abs(cx - px) * 0.01f
                if (cost < bestCost) { bestCost = cost; best = cx }
            }
            cx += 5f
        }
        set(best < px - 2f, best > px + 2f)
    }

    private fun set(l: Boolean, r: Boolean) {
        if (l != left) { if (l) g.keyDown(Key.LEFT) else g.keyUp(Key.LEFT); left = l }
        if (r != right) { if (r) g.keyDown(Key.RIGHT) else g.keyUp(Key.RIGHT); right = r }
    }
}

class GameTest {
    private val dt = 1f / 60f

    private fun Game.run(seconds: Float, each: () -> Unit = {}) {
        var t = 0f
        while (t < seconds) { each(); update(dt); t += dt }
    }

    private fun newGame(seed: Long = 1): Pair<Game, FakeHost> {
        val host = FakeHost()
        val g = Game(host, seed)
        g.setViewHeight(720f)
        g.startGame()
        return g to host
    }

    @Test(timeout = 60_000)
    fun formationHas46GargoylesInSixRows() {
        val (g, _) = newGame()
        assertEquals(46, g.enemies.size)
        val byKind = g.enemies.groupingBy { it.kind }.eachCount()
        assertEquals(2, byKind[EnemyKind.DREAD])
        assertEquals(6, byKind[EnemyKind.HORNED])
        assertEquals(8, byKind[EnemyKind.IMP])
        assertEquals(30, byKind[EnemyKind.BAT])
        assertEquals(listOf(2, 6, 8, 10, 10, 10), (0 until 6).map { r -> g.enemies.count { it.row == r } })
        assertEquals(1, g.wave)
        assertEquals(2, g.reserves)
    }

    @Test(timeout = 60_000)
    fun perchedKillScoresPerchPoints() {
        val (g, _) = newGame()
        val bat = g.enemies.first { it.kind == EnemyKind.BAT }
        g.killEnemy(bat, byBolt = true)
        assertEquals(30, g.score)
        assertEquals(45, g.aliveCount)
        assertEquals(0, g.streak)
    }

    @Test(timeout = 60_000)
    fun boltHitsTheGargoyleAboveTheWarden() {
        val (g, _) = newGame()
        g.run(Game.INTRO_TIME + 0.1f)
        g.keyDown(Key.FIRE)
        g.run(0.05f)
        g.keyUp(Key.FIRE)
        assertTrue(g.boltActive)
        g.run(1.0f)
        assertTrue("a bolt from the center should hit the flock", g.score > 0)
    }

    @Test(timeout = 60_000)
    fun divingKillsScoreMoreAndBuildACombo() {
        val (g, _) = newGame(seed = 3)
        g.run(Game.INTRO_TIME + 0.1f)
        var total = 0
        for (i in 1..3) {
            var e: Enemy? = null
            while (e == null) {
                g.launchDive()
                e = g.enemies.firstOrNull { it.diving && it.kind != EnemyKind.DREAD && it.leader == null }
            }
            g.killEnemy(e, byBolt = true)
            total += e.kind.divePts * i
            assertEquals(i, g.comboMult)
        }
        assertEquals(total, g.score)
    }

    @Test(timeout = 60_000)
    fun missingBreaksTheCombo() {
        val (g, _) = newGame(seed = 3)
        g.run(Game.INTRO_TIME + 0.1f)
        g.launchDive()
        g.killEnemy(g.enemies.first { it.diving }, byBolt = true)
        g.launchDive()
        g.killEnemy(g.enemies.first { it.diving }, byBolt = true)
        assertTrue(g.streak >= 2)
        // Fire where nothing is: far right edge after the flock has been cleared from that column.
        g.enemies.filter { it.alive }.forEach { g.killEnemy(it, byBolt = false) }
        g.keyDown(Key.FIRE)
        g.run(0.05f)
        g.keyUp(Key.FIRE)
        g.run(1.5f)
        assertEquals(0, g.streak)
    }

    @Test(timeout = 60_000)
    fun clearingTheFlockStartsTheNextWave() {
        val (g, _) = newGame()
        g.enemies.toList().forEach { g.killEnemy(it, byBolt = true) }
        assertEquals(0, g.aliveCount)
        g.run(Game.CLEAR_TIME + 0.1f)
        assertEquals(2, g.wave)
        assertEquals(46, g.aliveCount)
    }

    @Test(timeout = 60_000)
    fun embersCostLivesThenTheGameEnds() {
        val (g, host) = newGame()
        g.killEnemy(g.enemies.first(), byBolt = true) // some score
        repeat(3) { life ->
            // Wait for the respawn grace period and any respawn delay.
            var guard = 0
            while ((!g.playerAlive || g.invuln > 0f) && g.phase == Phase.PLAYING && guard++ < 1000) g.update(dt)
            assertTrue("warden should be back for life ${life + 1}", g.playerAlive)
            g.embers.add(Ember(g.playerX, g.playerY, 0f, 0f))
            g.update(dt)
            assertFalse(g.playerAlive)
        }
        g.run(2f)
        assertEquals(Phase.GAME_OVER, g.phase)
        assertEquals(g.score, host.saved)
        assertEquals(g.score, g.highScore)
    }

    @Test(timeout = 60_000)
    fun shieldRuneAbsorbsOneHit() {
        val (g, _) = newGame()
        g.run(2f)
        // Force a rune onto the warden.
        repeat(200) {
            if (g.shield) return@repeat
            g.launchDive()
            g.enemies.firstOrNull { it.diving }?.let { g.killEnemy(it, byBolt = true) }
            g.rune?.let { r -> r.x = g.playerX; r.y = g.playerY - 4f }
            g.update(dt)
        }
        assertTrue("should have picked up a shield rune", g.shield)
        g.run(1.6f) // let respawn grace expire
        g.embers.add(Ember(g.playerX, g.playerY, 0f, 0f))
        g.update(dt)
        assertTrue(g.playerAlive)
        assertFalse(g.shield)
    }

    @Test(timeout = 60_000)
    fun pauseFreezesTheGame() {
        val (g, _) = newGame()
        g.run(1f)
        g.pause()
        assertEquals(Phase.PAUSED, g.phase)
        val t = g.time
        g.run(1f)
        assertEquals(t, g.time, 0f)
        g.touchDown(0, 10f, 300f)
        assertEquals(Phase.PLAYING, g.phase)
    }

    @Test(timeout = 60_000)
    fun longAutopilotRunsStayConsistent() {
        var bestWave = 0
        for (seed in 1L..6L) {
            val (g, _) = newGame(seed)
            val bot = SkilledBot(g)
            var games = 0
            g.run(600f) {
                bot.step()
                if (g.phase == Phase.GAME_OVER) {
                    g.update(1.3f)
                    g.touchDown(0, 180f, 300f)
                    g.touchUp(0)
                    games++
                }
                check(g.aliveCount in 0..46)
                for (e in g.enemies) check(e.x.isFinite() && e.y.isFinite()) { "bad enemy position" }
                check(g.playerX in 14f..(Game.W - 14f))
                bestWave = maxOf(bestWave, g.wave)
            }
        }
        assertTrue("autopilot should clear at least one wave, best=$bestWave", bestWave >= 2)
    }

    @Test(timeout = 60_000)
    fun synthProducesSoundForEveryEffect() {
        for (s in Sound.entries) {
            val pcm = Synth.render(s)
            assertTrue("$s is empty", pcm.size > 500)
            assertTrue("$s is silent", pcm.any { abs(it.toInt()) > 1000 })
            val wav = Synth.wav(pcm)
            assertEquals('R'.code.toByte(), wav[0])
            assertEquals(44 + pcm.size * 2, wav.size)
        }
    }

    // ------------------------------------------------------------ difficulty selector & menus

    private fun tap(g: Game, x: Float, y: Float) {
        g.touchDown(0, x, y)
        g.touchUp(0)
    }

    @Test(timeout = 60_000)
    fun titleSelectorPicksDifficultyWithoutStarting() {
        val host = FakeHost()
        val g = Game(host, 1)
        g.setViewHeight(720f)
        assertEquals(Difficulty.NORMAL, g.difficulty)

        tap(g, g.pillX(Difficulty.HARD), g.pillY)
        assertEquals(Phase.TITLE, g.phase)
        assertEquals(Difficulty.HARD, g.difficulty)
        assertEquals(Difficulty.HARD, host.savedDifficulty)

        g.keyDown(Key.LEFT); g.keyUp(Key.LEFT)
        assertEquals(Difficulty.NORMAL, g.difficulty)
        g.keyDown(Key.LEFT); g.keyUp(Key.LEFT)
        g.keyDown(Key.LEFT); g.keyUp(Key.LEFT)
        assertEquals(Difficulty.EASY, g.difficulty)

        tap(g, Game.W / 2, 300f)
        assertEquals(Phase.PLAYING, g.phase)
        g.selectDifficulty(Difficulty.HARD)
        assertEquals("difficulty is locked during a game", Difficulty.EASY, g.difficulty)
    }

    @Test(timeout = 60_000)
    fun rememberedDifficultyIsUsed() {
        val g = Game(FakeHost(Difficulty.HARD), 1)
        assertEquals(Difficulty.HARD, g.difficulty)
    }

    @Test(timeout = 60_000)
    fun bestScoreIsKeptPerDifficulty() {
        val host = FakeHost()
        host.best[Difficulty.HARD] = 5000
        host.best[Difficulty.EASY] = 900
        val g = Game(host, 1)
        g.setViewHeight(720f)
        assertEquals(0, g.highScore)
        g.selectDifficulty(Difficulty.HARD)
        assertEquals(5000, g.highScore)
        g.selectDifficulty(Difficulty.EASY)
        assertEquals(900, g.highScore)

        g.startGame()
        g.enemies.take(30).forEach { g.killEnemy(it, byBolt = true) }
        g.back()
        g.back()
        assertEquals(Phase.TITLE, g.phase)
        assertEquals(g.score, host.best[Difficulty.EASY])
        assertEquals(5000, host.best[Difficulty.HARD])
    }

    @Test(timeout = 60_000)
    fun backAndMenuButtonsReturnToTitle() {
        val (g, _) = newGame()
        g.run(1f)
        assertTrue(g.back())
        assertEquals(Phase.PAUSED, g.phase)
        assertTrue(g.back())
        assertEquals(Phase.TITLE, g.phase)
        assertTrue(g.enemies.isEmpty())
        assertFalse("back on the title closes the app", g.back())

        g.startGame()
        g.pause()
        tap(g, Game.W / 2, g.menuBtnY - 5f)
        assertEquals(Phase.TITLE, g.phase)

        g.startGame()
        var guard = 0
        while (g.phase != Phase.GAME_OVER && guard++ < 20000) {
            if (g.playerAlive && g.invuln <= 0f) g.embers.add(Ember(g.playerX, g.playerY, 0f, 0f))
            g.update(dt)
        }
        tap(g, Game.W / 2, g.menuBtnY - 5f)
        assertEquals("menu needs the game-over delay", Phase.GAME_OVER, g.phase)
        g.run(1.3f)
        tap(g, Game.W / 2, g.menuBtnY - 5f)
        assertEquals(Phase.TITLE, g.phase)
    }

    // ------------------------------------------------------------ screenshots

    private fun shot(g: Game, name: String) {
        val s = 2
        val img = BufferedImage((Game.W * s).toInt(), (g.h * s).toInt(), BufferedImage.TYPE_INT_RGB)
        val g2 = img.createGraphics()
        g2.scale(s.toDouble(), s.toDouble())
        g.draw(Java2DGfx(g2))
        g2.dispose()
        val dir = File("build/screenshots").apply { mkdirs() }
        ImageIO.write(img, "png", File(dir, "$name.png"))
    }

    @Test(timeout = 60_000)
    fun screenshots() {
        val host = FakeHost()
        val g = Game(host, 11)
        g.setViewHeight(560f)
        g.run(1.0f) // "TAP TO START" is in its visible blink phase
        shot(g, "1_title_short")
        g.setViewHeight(800f)
        g.selectDifficulty(Difficulty.HARD)
        shot(g, "1_title_tall")
        g.selectDifficulty(Difficulty.NORMAL)
        g.setViewHeight(760f)
        shot(g, "1_title")

        g.startGame()
        g.run(0.8f)
        shot(g, "2_wave_intro")

        val bot = Bot(g)
        var tookAction = false
        g.run(40f) {
            bot.step()
            if (!tookAction && g.enemies.count { it.diving } >= 2 && g.embers.isNotEmpty() && g.playerAlive) {
                shot(g, "3_action")
                tookAction = true
            }
        }
        if (!tookAction) shot(g, "3_action")

        g.pause()
        shot(g, "4_paused")
        g.touchDown(0, 10f, 300f)

        var guard = 0
        while (g.phase != Phase.GAME_OVER && guard++ < 20000) {
            if (g.playerAlive && g.invuln <= 0f) g.embers.add(Ember(g.playerX, g.playerY, 0f, 0f))
            g.update(dt)
        }
        assertEquals(Phase.GAME_OVER, g.phase)
        g.run(1.5f)
        shot(g, "5_game_over")
    }
}
