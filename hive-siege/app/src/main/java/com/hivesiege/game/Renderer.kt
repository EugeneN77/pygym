package com.hivesiege.game

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import com.hivesiege.game.engine.Barrier
import com.hivesiege.game.engine.Config
import com.hivesiege.game.engine.Game
import com.hivesiege.game.engine.GameState
import com.hivesiege.game.engine.ParticleKind
import com.hivesiege.game.engine.PowerUp
import com.hivesiege.game.engine.ShotKind
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

/** Draws a Game onto a Canvas. Everything is vector-drawn in logical units after one transform. */
class Renderer {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
    }
    private val path = Path()
    private val stars = List(90) { Star(Random(it)) }

    fun draw(canvas: Canvas, game: Game, vp: Viewport, paused: Boolean) {
        canvas.drawColor(BG)
        drawStars(canvas, vp, game.clock)
        drawThumbZone(canvas, vp, game)

        canvas.save()
        canvas.translate(vp.offsetX, vp.offsetY)
        canvas.scale(vp.scale, vp.scale)

        drawHud(canvas, game)
        drawGround(canvas)
        game.barriers.forEach { drawBarrier(canvas, it) }

        if (game.state != GameState.TITLE) {
            drawFormation(canvas, game)
            game.comet?.let { drawComet(canvas, it.x, it.y, it.dir, game.clock) }
            game.pickup?.let { drawPickup(canvas, it.x, it.y, it.type, game.clock) }
            drawShots(canvas, game)
            val showPlayer = game.state == GameState.PLAYING || game.state == GameState.WAVE_CLEAR ||
                (game.state == GameState.DYING && game.lives > 0 && game.stateTime > Config.DYING_TIME - 0.4f &&
                    ((game.stateTime * 10).toInt() % 2 == 0))
            if (showPlayer) drawPlayer(canvas, game.player.x, Config.PLAYER_Y, game.clock, game.power)
        }
        drawParticles(canvas, game)

        when (game.state) {
            GameState.TITLE -> drawTitle(canvas, game)
            GameState.GAME_OVER -> drawGameOver(canvas, game)
            GameState.WAVE_CLEAR -> centerText(canvas, "WAVE ${game.wave} CLEARED", 150f, 11f, CYAN)
            else -> Unit
        }
        if (paused && game.state != GameState.TITLE && game.state != GameState.GAME_OVER) drawPaused(canvas)
        canvas.restore()
    }

    // ---- background ---------------------------------------------------------------------------

    private class Star(r: Random) {
        val x = r.nextFloat()
        val y = r.nextFloat()
        val size = 0.6f + r.nextFloat() * 1.6f
        val speed = 0.004f + r.nextFloat() * 0.012f
        val phase = r.nextFloat() * 6.28f
    }

    private fun drawStars(canvas: Canvas, vp: Viewport, t: Float) {
        val w = vp.widthPx.toFloat()
        val h = vp.heightPx.toFloat()
        fill.color = Color.WHITE
        for (s in stars) {
            val y = ((s.y + t * s.speed) % 1f) * h
            val twinkle = 0.35f + 0.65f * (0.5f + 0.5f * sin(t * 2f + s.phase))
            fill.alpha = (twinkle * 150).toInt()
            canvas.drawCircle(s.x * w, y, s.size * vp.scale / 3.2f, fill)
        }
        fill.alpha = 255
    }

    private fun drawThumbZone(canvas: Canvas, vp: Viewport, game: Game) {
        val top = vp.fieldBottom
        val zoneH = vp.heightPx - top
        if (zoneH < vp.scale * 30f) return
        val pad = vp.scale * 10f
        stroke.color = CYAN
        stroke.alpha = 40
        stroke.strokeWidth = vp.scale * 0.6f
        canvas.drawRoundRect(vp.offsetX + pad, top + pad, vp.offsetX + Config.W * vp.scale - pad,
            vp.heightPx - pad, pad, pad, stroke)
        stroke.alpha = 255
        // Chevron hint showing the ship follows the finger sideways.
        if (game.state == GameState.PLAYING || game.state == GameState.TITLE) {
            text.textSize = vp.scale * 7f
            text.color = CYAN
            text.alpha = 90
            canvas.drawText("◀  DRAG  ▶", vp.widthPx / 2f, top + zoneH / 2 + text.textSize / 3, text)
            text.alpha = 255
        }
    }

    // ---- HUD ----------------------------------------------------------------------------------

    private fun drawHud(canvas: Canvas, game: Game) {
        text.textSize = 7f
        text.textAlign = Paint.Align.LEFT
        label(canvas, "SCORE", 6f, 9f, DIM)
        label(canvas, "%05d".format(game.score), 6f, 19f, Color.WHITE)
        text.textAlign = Paint.Align.CENTER
        label(canvas, "HI", Config.W / 2, 9f, DIM)
        label(canvas, "%05d".format(game.highScore), Config.W / 2, 19f, MAGENTA)
        text.textAlign = Paint.Align.RIGHT
        label(canvas, "WAVE", Config.W - 6f, 9f, DIM)
        label(canvas, game.wave.toString(), Config.W - 6f, 19f, AMBER)
        text.textAlign = Paint.Align.CENTER

        // Lives below the ground line.
        val y = Config.GROUND_Y + 14f
        text.textSize = 8f
        text.textAlign = Paint.Align.LEFT
        label(canvas, game.lives.toString(), 6f, y + 3f, Color.WHITE)
        text.textAlign = Paint.Align.CENTER
        for (i in 0 until (game.lives - 1).coerceIn(0, 6)) drawShipShape(canvas, 22f + i * 15f, y, 0.8f, LIME)

        // Power-up timer.
        game.power?.let { p ->
            val frac = game.powerTime / Config.POWER_DURATION
            val col = powerColor(p)
            text.textSize = 6f
            text.textAlign = Paint.Align.RIGHT
            label(canvas, if (p == PowerUp.SPREAD) "SPREAD" else "RAPID", Config.W - 6f, y + 2f, col)
            text.textAlign = Paint.Align.CENTER
            fill.color = col
            fill.alpha = 200
            canvas.drawRect(Config.W - 90f, y - 1.5f, Config.W - 90f + 40f * frac, y + 1.5f, fill)
            fill.alpha = 255
        }
    }

    private fun label(canvas: Canvas, s: String, x: Float, y: Float, color: Int) {
        text.color = color
        canvas.drawText(s, x, y, text)
    }

    private fun drawGround(canvas: Canvas) {
        stroke.color = CYAN
        stroke.strokeWidth = 2.2f
        stroke.alpha = 50
        canvas.drawLine(2f, Config.GROUND_Y, Config.W - 2f, Config.GROUND_Y, stroke)
        stroke.strokeWidth = 0.7f
        stroke.alpha = 255
        canvas.drawLine(2f, Config.GROUND_Y, Config.W - 2f, Config.GROUND_Y, stroke)
    }

    // ---- barriers -----------------------------------------------------------------------------

    private fun drawBarrier(canvas: Canvas, b: Barrier) {
        path.reset()
        val s = Config.BARRIER_CELL
        val r = s * 0.62f
        for (row in 0 until Config.BARRIER_ROWS) for (col in 0 until Config.BARRIER_COLS) {
            if (!b.cells[row][col]) continue
            // Offset odd rows by half a cell for a honeycomb look.
            val cx = b.left + col * s + s / 2 + if (row % 2 == 1) s * 0.25f else -s * 0.25f
            val cy = b.top + row * s + s / 2
            hexagon(path, cx, cy, r)
        }
        fill.color = TEAL
        fill.alpha = 70
        canvas.drawPath(path, fill)
        fill.alpha = 255
        stroke.color = TEAL
        stroke.strokeWidth = 0.35f
        canvas.drawPath(path, stroke)
    }

    private fun hexagon(p: Path, cx: Float, cy: Float, r: Float) {
        for (i in 0..5) {
            val a = Math.toRadians((60.0 * i) + 30.0)
            val x = cx + r * cos(a).toFloat()
            val y = cy + r * sin(a).toFloat()
            if (i == 0) p.moveTo(x, y) else p.lineTo(x, y)
        }
        p.close()
    }

    // ---- drones -------------------------------------------------------------------------------

    private fun drawFormation(canvas: Canvas, game: Game) {
        val f = game.formation
        for (r in 0 until Config.ROWS) for (c in 0 until Config.COLS) {
            if (!f.isAlive(r, c)) continue
            drawDrone(canvas, Game.tierOf(r), f.x(c), f.y(r), f.frame)
        }
    }

    /** tier 0 = diamond scout, 1 = hex drone, 2 = tri-wing. */
    fun drawDrone(canvas: Canvas, tier: Int, x: Float, y: Float, frame: Int) {
        val color = TIER_COLORS[tier]
        path.reset()
        when (tier) {
            0 -> {
                val w = if (frame == 0) 5f else 4f
                path.moveTo(x, y - 4.5f); path.lineTo(x + w, y); path.lineTo(x, y + 4.5f); path.lineTo(x - w, y); path.close()
                glow(canvas, path, color)
                fill.color = BG
                canvas.drawCircle(x, y, 1.3f, fill)
                fill.color = color
                canvas.drawCircle(x, y, if (frame == 0) 0.7f else 1.0f, fill)
            }
            1 -> {
                hexagon(path, x, y, 4f)
                glow(canvas, path, color, filled = false)
                fill.color = color
                canvas.drawCircle(x, y, 1.4f, fill)
                stroke.color = color
                stroke.strokeWidth = 0.8f
                val spread = if (frame == 0) 2.5f else 1.2f
                canvas.drawLine(x - 3.4f, y - 2f, x - 4.5f - spread, y - 4.5f, stroke)
                canvas.drawLine(x + 3.4f, y - 2f, x + 4.5f + spread, y - 4.5f, stroke)
            }
            else -> {
                val flap = if (frame == 0) -2.5f else 1.5f
                path.moveTo(x - 2.5f, y - 2.5f); path.lineTo(x + 2.5f, y - 2.5f); path.lineTo(x, y + 4f); path.close()
                path.moveTo(x - 2.5f, y - 2.5f); path.lineTo(x - 6f, y + flap); path.lineTo(x - 2f, y + 0.5f); path.close()
                path.moveTo(x + 2.5f, y - 2.5f); path.lineTo(x + 6f, y + flap); path.lineTo(x + 2f, y + 0.5f); path.close()
                glow(canvas, path, color)
            }
        }
    }

    private fun glow(canvas: Canvas, p: Path, color: Int, filled: Boolean = true) {
        stroke.color = color
        stroke.alpha = 55
        stroke.strokeWidth = 2.6f
        canvas.drawPath(p, stroke)
        stroke.alpha = 255
        stroke.strokeWidth = 0.8f
        canvas.drawPath(p, stroke)
        if (filled) {
            fill.color = color
            fill.alpha = 150
            canvas.drawPath(p, fill)
            fill.alpha = 255
        }
    }

    // ---- player, shots, comet, pickups ----------------------------------------------------------

    private fun drawPlayer(canvas: Canvas, x: Float, y: Float, t: Float, power: PowerUp?) {
        // Engine flicker.
        fill.color = AMBER
        fill.alpha = 160
        val flame = 2f + 1.2f * sin(t * 40f)
        canvas.drawOval(x - 1.6f, y + 3f, x + 1.6f, y + 3f + flame + 1.5f, fill)
        fill.alpha = 255
        drawShipShape(canvas, x, y, 1f, if (power != null) powerColor(power) else LIME)
    }

    private fun drawShipShape(canvas: Canvas, x: Float, y: Float, k: Float, color: Int) {
        path.reset()
        path.moveTo(x, y - 5f * k)
        path.lineTo(x + 2f * k, y - 1f * k)
        path.lineTo(x + 6.5f * k, y + 3.5f * k)
        path.lineTo(x + 2f * k, y + 2.5f * k)
        path.lineTo(x, y + 4f * k)
        path.lineTo(x - 2f * k, y + 2.5f * k)
        path.lineTo(x - 6.5f * k, y + 3.5f * k)
        path.lineTo(x - 2f * k, y - 1f * k)
        path.close()
        glow(canvas, path, color)
    }

    private fun drawShots(canvas: Canvas, game: Game) {
        for (s in game.playerShots) {
            stroke.color = Color.WHITE
            stroke.strokeWidth = 2.4f
            stroke.alpha = 60
            canvas.drawLine(s.x, s.y, s.x - s.vx * 0.012f, s.y + 4f, stroke)
            stroke.alpha = 255
            stroke.strokeWidth = 0.9f
            canvas.drawLine(s.x, s.y, s.x - s.vx * 0.012f, s.y + 4f, stroke)
        }
        for (s in game.enemyShots) {
            stroke.strokeWidth = 0.9f
            when (s.kind) {
                ShotKind.ZIGZAG -> {
                    stroke.color = RED
                    val flip = if ((s.age * 12).toInt() % 2 == 0) 1f else -1f
                    path.reset()
                    path.moveTo(s.x, s.y - 6f)
                    path.lineTo(s.x + 1.5f * flip, s.y - 4.5f)
                    path.lineTo(s.x - 1.5f * flip, s.y - 1.5f)
                    path.lineTo(s.x, s.y)
                    canvas.drawPath(path, stroke)
                }
                ShotKind.AIMED -> {
                    stroke.color = AMBER
                    canvas.drawLine(s.x, s.y - 6f, s.x, s.y, stroke)
                    fill.color = AMBER
                    canvas.drawCircle(s.x, s.y, 1.2f, fill)
                }
                else -> {
                    stroke.color = VIOLET
                    stroke.strokeWidth = 0.7f
                    canvas.drawLine(s.x, s.y - 8f, s.x, s.y, stroke)
                }
            }
        }
    }

    private fun drawComet(canvas: Canvas, x: Float, y: Float, dir: Int, t: Float) {
        // Tail streams behind the direction of travel.
        for (i in 1..6) {
            fill.color = ORANGE
            fill.alpha = 130 - i * 18
            canvas.drawCircle(x - dir * i * 2.6f, y + sin(t * 20f + i) * 0.5f, 3.4f - i * 0.4f, fill)
        }
        fill.color = ORANGE
        fill.alpha = 80
        canvas.drawCircle(x, y, 6f, fill)
        fill.alpha = 255
        canvas.drawCircle(x, y, 3.6f, fill)
        fill.color = Color.WHITE
        canvas.drawCircle(x, y, 1.6f, fill)
    }

    private fun drawPickup(canvas: Canvas, x: Float, y: Float, type: PowerUp, t: Float) {
        val color = powerColor(type)
        path.reset()
        hexagon(path, x, y, 4.5f + 0.4f * sin(t * 8f))
        glow(canvas, path, color, filled = false)
        text.textSize = 6f
        label(canvas, when (type) { PowerUp.SPREAD -> "S"; PowerUp.RAPID -> "R"; PowerUp.REPAIR -> "+" }, x, y + 2.1f, color)
    }

    private fun drawParticles(canvas: Canvas, game: Game) {
        for (p in game.particles) {
            fill.color = when (p.kind) {
                0, 1, 2 -> TIER_COLORS[p.kind]
                ParticleKind.PLAYER -> LIME
                ParticleKind.COMET -> ORANGE
                else -> Color.WHITE
            }
            fill.alpha = (255 * (p.life / p.maxLife)).toInt().coerceIn(0, 255)
            canvas.drawRect(p.x - 0.6f, p.y - 0.6f, p.x + 0.6f, p.y + 0.6f, fill)
        }
        fill.alpha = 255
    }

    // ---- overlays -----------------------------------------------------------------------------

    private fun drawTitle(canvas: Canvas, game: Game) {
        val pulse = 0.6f + 0.4f * sin(game.clock * 3f)
        text.textSize = 26f
        text.color = MAGENTA
        text.alpha = 60
        canvas.drawText("HIVE", Config.W / 2, 62f, text)
        canvas.drawText("SIEGE", Config.W / 2, 88f, text)
        text.alpha = 255
        text.textSize = 24f
        label(canvas, "HIVE", Config.W / 2, 62f, MAGENTA)
        label(canvas, "SIEGE", Config.W / 2, 88f, CYAN)

        text.textSize = 7f
        val rows = listOf(0 to "30 PTS", 1 to "20 PTS", 2 to "10 PTS")
        rows.forEachIndexed { i, (tier, pts) ->
            val y = 112f + i * 15f
            drawDrone(canvas, tier, 86f, y, ((game.clock * 2).toInt() % 2))
            text.textAlign = Paint.Align.LEFT
            label(canvas, "= $pts", 100f, y + 2.5f, Color.WHITE)
            text.textAlign = Paint.Align.CENTER
        }
        drawComet(canvas, 88f, 157f, 1, game.clock)
        text.textAlign = Paint.Align.LEFT
        label(canvas, "= ??? + POWER", 100f, 159.5f, Color.WHITE)
        text.textAlign = Paint.Align.CENTER

        text.textSize = 9f
        text.color = Color.WHITE
        text.alpha = (255 * pulse).toInt()
        canvas.drawText("TAP TO START", Config.W / 2, 192f, text)
        text.alpha = 255
        text.textSize = 6f
        label(canvas, "DRAG TO MOVE  ·  HOLD TO FIRE", Config.W / 2, 204f, DIM)
    }

    private fun drawGameOver(canvas: Canvas, game: Game) {
        fill.color = BG
        fill.alpha = 170
        canvas.drawRect(20f, 96f, Config.W - 20f, 190f, fill)
        fill.alpha = 255
        stroke.color = RED
        stroke.strokeWidth = 0.8f
        canvas.drawRoundRect(20f, 96f, Config.W - 20f, 190f, 4f, 4f, stroke)
        text.textSize = 18f
        label(canvas, "GAME OVER", Config.W / 2, 124f, RED)
        text.textSize = 9f
        label(canvas, "SCORE ${game.score}", Config.W / 2, 144f, Color.WHITE)
        val best = game.score > 0 && game.score >= game.highScore
        label(canvas, if (best) "NEW HIGH SCORE!" else "HI ${game.highScore}", Config.W / 2, 158f, if (best) AMBER else DIM)
        if (game.stateTime >= Config.GAME_OVER_LOCK) {
            text.textSize = 8f
            label(canvas, "TAP TO PLAY AGAIN", Config.W / 2, 178f, CYAN)
        }
    }

    private fun drawPaused(canvas: Canvas) {
        fill.color = BG
        fill.alpha = 190
        canvas.drawRect(0f, 0f, Config.W, Config.H, fill)
        fill.alpha = 255
        text.textSize = 16f
        label(canvas, "PAUSED", Config.W / 2, 140f, CYAN)
        text.textSize = 8f
        label(canvas, "TAP TO RESUME", Config.W / 2, 158f, Color.WHITE)
    }

    private fun centerText(canvas: Canvas, s: String, y: Float, size: Float, color: Int) {
        text.textSize = size
        label(canvas, s, Config.W / 2, y, color)
    }

    private fun powerColor(p: PowerUp) = when (p) {
        PowerUp.SPREAD -> VIOLET
        PowerUp.RAPID -> AMBER
        PowerUp.REPAIR -> TEAL
    }

    companion object {
        val BG = Color.rgb(7, 10, 28)
        val MAGENTA = Color.rgb(255, 61, 203)
        val CYAN = Color.rgb(46, 242, 224)
        val AMBER = Color.rgb(255, 194, 51)
        val LIME = Color.rgb(184, 255, 92)
        val TEAL = Color.rgb(61, 255, 170)
        val RED = Color.rgb(255, 84, 112)
        val VIOLET = Color.rgb(170, 120, 255)
        val ORANGE = Color.rgb(255, 140, 40)
        val DIM = Color.rgb(120, 130, 170)
        val TIER_COLORS = intArrayOf(MAGENTA, CYAN, AMBER)
    }
}
