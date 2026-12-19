package com.example.ironlotus

import kotlin.math.ceil

object Palette {
    private fun c(v: Long) = v.toInt()
    val WHITE = c(0xFFFFFFFF)
    val SHADOW = c(0xFF120A14)
    val LABEL = c(0xFFFFD040)
    val TITLE = c(0xFFFFD84A)
    val TITLE_EDGE = c(0xFF8A1E2A)
    val RED = c(0xFFFF4A3A)
    val GOLD = c(0xFFE8B830)
    val GOLD_LIGHT = c(0xFFFFF0A0)
    val CHI = c(0xFF7FF0FF)
    val CHI_CORE = c(0xFFEFFFFF)
    val SPARK = c(0xFFFFF4C0)
    val SPARK_EDGE = c(0xFFFFB030)
    val GUARD = c(0xFFA8D8FF)
    val FLOOR_SHADOW = c(0xFF7C6656)
    val PIP = c(0xFFFF8AB8)
    val BLACK = c(0xFF000000)
}

data class HudInfo(val score: Int, val hi: Int, val stage: Int, val lives: Int, val frame: Int)

/** Top-of-screen health bars: 25 segments of 4 HP, filling from the outer edge. */
object Hud {
    const val SEGS = 25
    const val SEG = 4
    const val BAR_Y = 17
    const val BAR_H = 5
    const val LEFT_X = 8
    const val RIGHT_X = 232
    val LIT = 0xFFFFC830.toInt()
    val LOW = 0xFFFF5A3A.toInt()
    val EMPTY = 0xFF4A1A14.toInt()
    val FRAME = 0xFF0C0608.toInt()

    fun segments(hp: Int) = ceil(hp / SEG.toFloat()).toInt()

    private fun segX(i: Int, left: Boolean) = if (left) LEFT_X + i * SEG else RIGHT_X - (i + 1) * SEG

    fun draw(pix: Pix, hp: Int, left: Boolean, frame: Int) {
        val x0 = if (left) LEFT_X else RIGHT_X - SEGS * SEG
        pix.fill(x0 - 1, BAR_Y - 1, SEGS * SEG + 1, BAR_H + 2, FRAME)
        val lit = segments(hp)
        val danger = hp in 1..20 && (frame / 8) % 2 == 0
        for (i in 0 until SEGS) {
            val c = when {
                i >= lit -> EMPTY
                danger -> LOW
                else -> LIT
            }
            pix.fill(segX(i, left), BAR_Y, SEG - 1, BAR_H, c)
        }
    }

    /** Counts lit segments as drawn, for tests. */
    fun litSegments(pix: Pix, left: Boolean): Int =
        (0 until SEGS).count { i -> pix[segX(i, left) + 1, BAR_Y + 2].let { it == LIT || it == LOW } }
}

/** Composes the 240x160 frame for every phase of the [Game]. */
class Renderer {
    val pix = Pix(SCREEN_W, SCREEN_H)
    private val backdrop = Pix(SCREEN_W, SCREEN_H).also { Stage.paint(it) }
    private var frame = 0

    private class Effect(val x: Float, val y: Float, val block: Boolean) {
        var age = 0
    }

    private val effects = mutableListOf<Effect>()

    /** Advances effects by one game step and picks up new hits from the current match. */
    fun update(game: Game) {
        frame++
        effects.forEach { it.age++ }
        effects.removeAll { it.age > 10 }
        val m = game.match ?: return
        if (game.phase != Phase.FIGHT && game.phase != Phase.KO) return
        for (e in m.frameEvents) when (e) {
            is Event.Hit -> effects += Effect(e.x, e.y, false)
            is Event.Block -> effects += Effect(e.x, e.y, true)
            else -> Unit
        }
    }

    fun draw(game: Game): Pix {
        val hud = HudInfo(game.score, game.hi, game.stage, game.lives, frame)
        val m = game.match
        when (game.phase) {
            Phase.TITLE -> drawTitle(pix, game.hi, frame)
            Phase.GAME_OVER -> drawGameOver(pix, game.score, game.phaseTimer)
            Phase.ENDING -> drawEnding(pix, game.score, game.phaseTimer)
            else -> {
                drawFight(pix, m!!, hud)
                when (game.phase) {
                    Phase.INTRO -> intro(game)
                    Phase.KO -> knockout(game, m)
                    Phase.RESULT -> result(game)
                    else -> Unit
                }
            }
        }
        return pix
    }

    fun drawFight(pix: Pix, m: Match, hud: HudInfo) {
        pix.copyFrom(backdrop)
        val fighters = listOf(m.enemy, m.player).sortedBy { if (it.state == FState.ATTACK) 1 else 0 }
        for (f in fighters) {
            val rx = (9f - f.y / 6f).coerceAtLeast(4f)
            pix.ellipse(f.x.toInt(), FLOOR_Y + 1, rx, 1.6f, Palette.FLOOR_SHADOW)
        }
        for (f in fighters) fighter(pix, f, hud.frame)
        for (p in m.projectiles) projectile(pix, p)
        for (e in effects) effect(pix, e)
        Stage.petals(pix, hud.frame)
        hudBar(pix, m, hud)
    }

    private fun fighter(pix: Pix, f: Fighter, frame: Int) {
        val mv = f.move
        if (f.state == FState.ATTACK && mv != null && mv.teleport && f.timer < mv.startup + mv.active) {
            for (i in 0 until 6) {
                val a = (f.timer * 0.5f + i)
                pix.disc((f.x + 8 * kotlin.math.cos(a)).toInt(), (FLOOR_Y - 20 - 10 * kotlin.math.sin(a)).toInt(), 2f, Palette.CHI)
            }
            if ((f.timer / 2) % 2 == 1) return
        }
        Figure.draw(pix, Looks.of(f.spec), Poses.forFighter(f, frame), f.x, FLOOR_Y - f.y, f.facing, frame)
        if (f.state == FState.ATTACK && mv?.parry == true && f.active) {
            val hx = (f.x + f.facing * 14).toInt()
            pix.line(hx, FLOOR_Y - 38, hx + f.facing * 3, FLOOR_Y - 20, 1, Palette.GUARD)
        }
    }

    private fun projectile(pix: Pix, p: Projectile) {
        val x = p.x.toInt()
        val y = FLOOR_Y - p.y.toInt()
        if (p.shot.kind == 0) {
            val wide = (p.age / 3) % 2 == 0
            pix.ellipse(x, y, if (wide) 6f else 2.5f, 4f, Palette.GOLD)
            pix.ellipse(x, y, if (wide) 2f else 1f, 1.5f, Palette.GOLD_LIGHT)
        } else {
            for (i in 1..3) pix.disc(x - p.dir * i * 5, y, 3f - i * 0.7f, Palette.CHI)
            pix.disc(x, y, if ((p.age / 2) % 2 == 0) 5f else 4f, Palette.CHI)
            pix.disc(x, y, 2f, Palette.CHI_CORE)
        }
    }

    private fun effect(pix: Pix, e: Effect) {
        val x = e.x.toInt()
        val y = FLOOR_Y - e.y.toInt()
        val r = if (e.age < 4) 3 + e.age * 2 else 11 - e.age
        if (r <= 0) return
        val edge = if (e.block) Palette.GUARD else Palette.SPARK_EDGE
        pix.line(x - r, y, x + r, y, 1, edge)
        pix.line(x, y - r, x, y + r, 1, edge)
        pix.line(x - r * 2 / 3, y - r * 2 / 3, x + r * 2 / 3, y + r * 2 / 3, 1, Palette.SPARK)
        pix.line(x - r * 2 / 3, y + r * 2 / 3, x + r * 2 / 3, y - r * 2 / 3, 1, Palette.SPARK)
        pix.disc(x, y, if (e.age < 3) 2f else 1f, Palette.WHITE)
    }

    private fun pad(n: Int) = n.toString().padStart(6, '0')

    private fun hudBar(pix: Pix, m: Match, hud: HudInfo) {
        pix.tint(0, 0, SCREEN_W, 25, Palette.BLACK, 0.5f)
        PixelFont.draw(pix, "SCORE", 4, 2, 1, Palette.LABEL)
        PixelFont.draw(pix, pad(hud.score), 26, 2, 1, Palette.WHITE)
        PixelFont.draw(pix, "HI", 98, 2, 1, Palette.LABEL)
        PixelFont.draw(pix, pad(hud.hi), 108, 2, 1, Palette.WHITE)
        PixelFont.drawRight(pix, "STAGE ${hud.stage}", 236, 2, 1, Palette.LABEL)
        PixelFont.draw(pix, m.player.spec.name, Hud.LEFT_X, 10, 1, Palette.WHITE, Palette.SHADOW)
        val px = Hud.LEFT_X + PixelFont.width(m.player.spec.name) + 4
        for (i in 0 until hud.lives) {
            pix.fill(px + i * 5 + 1, 10, 1, 3, Palette.PIP)
            pix.fill(px + i * 5, 11, 3, 1, Palette.PIP)
        }
        PixelFont.drawRight(pix, m.enemy.spec.name, Hud.RIGHT_X, 10, 1, Palette.WHITE, Palette.SHADOW)
        Hud.draw(pix, m.player.hp, true, hud.frame)
        Hud.draw(pix, m.enemy.hp, false, hud.frame)
        val secs = ceil(m.timerFrames / FPS.toFloat()).toInt().coerceIn(0, 99)
        val tc = if (secs <= 10 && (hud.frame / 15) % 2 == 0) Palette.RED else Palette.WHITE
        PixelFont.drawCentered(pix, secs.toString().padStart(2, '0'), SCREEN_W / 2, 11, 2, tc, Palette.SHADOW)
    }

    private fun banner(text: String, y: Int, scale: Int, color: Int) =
        PixelFont.drawCentered(pix, text, SCREEN_W / 2, y, scale, color, Palette.SHADOW)

    private fun intro(game: Game) {
        val t = game.phaseTimer
        if (t < 105) {
            banner("STAGE ${game.stage}", 46, 2, Palette.WHITE)
            if (t > 25) banner("VS ${game.opponent.name}", 64, 2, Palette.TITLE)
        } else if ((t / 6) % 2 == 0 || t > 130) {
            banner("FIGHT!", 52, 4, Palette.RED)
        }
    }

    private fun knockout(game: Game, m: Match) {
        val t = game.phaseTimer
        val timeUp = m.events.any { it is Event.TimeOver }
        if (t < 70 || (t / 8) % 2 == 0) banner(if (timeUp) "TIME" else "K.O.", 46, 4, Palette.RED)
        if (t >= 70) {
            val w = if (m.result == Winner.PLAYER) m.player.spec.name else m.enemy.spec.name
            banner("$w WINS", 74, 2, Palette.TITLE)
        }
    }

    private fun result(game: Game) {
        pix.tint(44, 40, 152, 72, Palette.BLACK, 0.65f)
        val b = game.bonus
        if (game.won && b != null) {
            banner("YOU WIN", 46, 2, Palette.TITLE)
            val rows = listOf("KO BONUS" to b.ko, "TIME BONUS" to b.time, "PERFECT" to b.perfect)
            for ((i, r) in rows.withIndex()) {
                val y = 66 + i * 9
                if (game.phaseTimer < 20 + i * 15) break
                PixelFont.draw(pix, r.first, 60, y, 1, Palette.LABEL)
                PixelFont.drawRight(pix, r.second.toString(), 180, y, 1, Palette.WHITE)
            }
        } else {
            banner("YOU LOSE", 50, 2, Palette.RED)
            val left = if (game.lives > 0) "LIVES LEFT ${game.lives}" else "NO LIVES LEFT"
            banner(left, 74, 1, Palette.WHITE)
        }
    }

    private fun lotus(pix: Pix, cx: Int, cy: Int) {
        val pink = 0xFFF27AAE.toInt()
        val light = 0xFFFFC2DC.toInt()
        val deep = 0xFFB8406E.toInt()
        for ((dx, rx) in listOf(-14 to 7f, 14 to 7f)) pix.ellipse(cx + dx, cy + 2, rx, 3.5f, deep)
        for ((dx, rx) in listOf(-8 to 5f, 8 to 5f)) pix.ellipse(cx + dx, cy - 2, rx, 6f, pink)
        pix.ellipse(cx, cy - 4, 4.5f, 9f, light)
        pix.fill(cx - 18, cy + 5, 37, 2, 0xFF3E8A5A.toInt())
    }

    fun drawTitle(pix: Pix, hi: Int, frame: Int) {
        pix.copyFrom(backdrop)
        Stage.petals(pix, frame)
        pix.tint(0, 0, SCREEN_W, SCREEN_H, Palette.BLACK, 0.35f)
        lotus(pix, SCREEN_W / 2, 44)
        PixelFont.drawCentered(pix, "IRON LOTUS", SCREEN_W / 2 + 1, 63, 3, Palette.TITLE_EDGE)
        PixelFont.drawCentered(pix, "IRON LOTUS", SCREEN_W / 2, 62, 3, Palette.TITLE)
        PixelFont.drawCentered(pix, "FIVE MASTERS. ONE PATH.", SCREEN_W / 2, 84, 1, Palette.WHITE, Palette.SHADOW)
        if ((frame / 20) % 2 == 0) PixelFont.drawCentered(pix, "PRESS PUNCH", SCREEN_W / 2, 112, 1, Palette.LABEL, Palette.SHADOW)
        PixelFont.drawCentered(pix, "HI ${pad(hi)}", SCREEN_W / 2, 140, 1, Palette.WHITE, Palette.SHADOW)
    }

    fun drawGameOver(pix: Pix, score: Int, t: Int) {
        pix.copyFrom(backdrop)
        pix.tint(0, 0, SCREEN_W, SCREEN_H, Palette.BLACK, 0.6f)
        PixelFont.drawCentered(pix, "GAME OVER", SCREEN_W / 2, 56, 3, Palette.RED, Palette.SHADOW)
        PixelFont.drawCentered(pix, "SCORE ${pad(score)}", SCREEN_W / 2, 84, 1, Palette.WHITE)
        if (t > 60 && (t / 20) % 2 == 0) PixelFont.drawCentered(pix, "PRESS PUNCH", SCREEN_W / 2, 110, 1, Palette.LABEL)
    }

    fun drawEnding(pix: Pix, score: Int, t: Int) {
        pix.copyFrom(backdrop)
        for (i in 0..3) Stage.petals(pix, t * 2 + i * 97)
        pix.tint(0, 0, SCREEN_W, 40, Palette.BLACK, 0.4f)
        val kai = Fighter(Roster.KAI, SCREEN_W / 2f, 1)
        Figure.draw(pix, Looks.KAI, Poses.of(Pose.WIN), kai.x, FLOOR_Y.toFloat(), 1, t)
        PixelFont.drawCentered(pix, "THE FIVE MASTERS BOW", SCREEN_W / 2, 10, 1, Palette.WHITE, Palette.SHADOW)
        PixelFont.drawCentered(pix, "THE LOTUS BLOOMS", SCREEN_W / 2, 22, 2, Palette.TITLE, Palette.SHADOW)
        PixelFont.drawCentered(pix, "SCORE ${pad(score)}", SCREEN_W / 2, 50, 1, Palette.WHITE, Palette.SHADOW)
        if (t > 120) PixelFont.drawCentered(pix, "NOW THE PATH GROWS STEEPER", SCREEN_W / 2, 62, 1, Palette.LABEL, Palette.SHADOW)
    }
}
