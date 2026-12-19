package com.example.ironlotus

import com.example.ironlotus.TestKit.hold
import com.example.ironlotus.TestKit.run
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

class RenderTest {
    private val out = File("build/screenshots").apply { mkdirs() }

    private fun save(pix: Pix, name: String, scale: Int = 3) {
        Png.write(pix, File(out, "$name.png"), scale)
    }

    private fun count(pix: Pix, color: Int, x0: Int = 0, y0: Int = 0, x1: Int = pix.w, y1: Int = pix.h): Int {
        var n = 0
        for (y in y0 until y1) for (x in x0 until x1) if (pix[x, y] == color) n++
        return n
    }

    private fun idleGame() = Game(Random(1), 4200) { _, _, _ -> { _, _, _ -> Input.NONE } }

    private fun fightGame(): Game {
        val g = idleGame()
        g.step(Input(punch = true))
        while (g.phase != Phase.FIGHT) g.step(Input.NONE)
        return g
    }

    @Test
    fun titleScreen() {
        val g = idleGame()
        val r = Renderer()
        r.update(g)
        val pix = r.draw(g)
        save(pix, "title")
        assertTrue(count(pix, Palette.TITLE, 40, 40, 200, 100) > 200)
    }

    @Test
    fun fightScreenHudShowsHealth() {
        val g = fightGame()
        g.match!!.enemy.hp = 52
        g.match!!.player.hp = 100
        val r = Renderer()
        r.update(g)
        val pix = r.draw(g)
        save(pix, "fight")
        assertEquals(25, Hud.litSegments(pix, left = true))
        assertEquals(13, Hud.litSegments(pix, left = false))
        val kai = Looks.of(Roster.KAI)
        assertTrue(count(pix, kai.gi, 50, 90, 90, FLOOR_Y + 1) > 30)
        val river = Looks.of(Roster.RIVER)
        assertTrue(count(pix, river.gi, 150, 90, 190, FLOOR_Y + 1) > 30)
    }

    @Test
    fun introAndResultScreens() {
        val g = idleGame()
        val r = Renderer()
        g.step(Input(punch = true))
        repeat(20) { g.step(Input.NONE); r.update(g) }
        save(r.draw(g), "intro")
        while (g.phase != Phase.FIGHT) { g.step(Input.NONE); r.update(g) }
        val m = g.match!!
        m.enemy.x = m.player.x + 20f
        m.enemy.hp = 1
        g.step(Input(punch = true)); r.update(g)
        repeat(8) { g.step(Input.NONE); r.update(g) }
        save(r.draw(g), "ko")
        while (g.phase != Phase.RESULT) { g.step(Input.NONE); r.update(g) }
        repeat(30) { g.step(Input.NONE); r.update(g) }
        save(r.draw(g), "result")
    }

    @Test
    fun gameOverAndEndingScreens() {
        val r = Renderer()
        val pix = Pix(SCREEN_W, SCREEN_H)
        r.drawGameOver(pix, 123400, 200)
        save(pix, "gameover")
        r.drawEnding(pix, 98700, 200)
        save(pix, "ending")
        assertTrue(count(pix, Palette.TITLE) > 50)
    }

    /** Every fighter in a row of poses, for eyeballing. */
    @Test
    fun poseSheet() {
        val poses = Pose.entries
        val all = listOf(Roster.KAI) + Roster.opponents
        val sheet = Pix(poses.size * 40, all.size * 60)
        sheet.fill(0, 0, sheet.w, sheet.h, 0xFF808890.toInt())
        for ((row, spec) in all.withIndex()) for ((col, pose) in poses.withIndex()) {
            val air = pose == Pose.JUMP || pose == Pose.FLY_KICK || pose == Pose.AIR_PUNCH || pose == Pose.KNEE
            Figure.draw(sheet, Looks.of(spec), Poses.of(pose), col * 40 + 16f, row * 60 + 56f - if (air) 6f else 0f, 1, 0)
        }
        save(sheet, "poses", 4)
    }

    @Test
    fun everyOpponentInAction() {
        val r = Renderer()
        for ((i, spec) in Roster.opponents.withIndex()) {
            val m = Match(Fighter(Roster.KAI, 90f, 1), Fighter(spec, 140f, -1), Random(1))
            m.run(1, p = Input(kick = true), e = Input(special = true))
            m.hold(9)
            val pix = Pix(SCREEN_W, SCREEN_H)
            r.drawFight(pix, m, HudInfo(score = 1200 * i, hi = 50000, stage = i + 1, lives = 3, frame = 40))
            save(pix, "vs_${spec.name.lowercase()}")
            assertTrue(count(pix, Looks.of(spec).gi) > 20)
        }
    }

    @Test
    fun projectileIsDrawn() {
        val m = Match(Fighter(Roster.KAI, 60f, 1), Fighter(Roster.HOLLOW, 180f, -1), Random(1))
        m.run(1, e = Input(special = true))
        m.hold(30)
        val p = m.projectiles.single()
        val pix = Pix(SCREEN_W, SCREEN_H)
        Renderer().drawFight(pix, m, HudInfo(0, 0, 4, 3, 0))
        save(pix, "cymbal")
        val sx = p.x.toInt()
        val sy = FLOOR_Y - p.y.toInt()
        assertTrue(count(pix, Palette.GOLD, sx - 8, sy - 6, sx + 8, sy + 6) > 6)
    }
}
