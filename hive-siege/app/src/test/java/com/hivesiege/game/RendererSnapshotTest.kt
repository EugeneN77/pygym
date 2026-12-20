package com.hivesiege.game

import android.graphics.Bitmap
import android.graphics.Canvas
import com.hivesiege.game.engine.Config
import com.hivesiege.game.engine.Game
import org.junit.Assert.assertNotEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config as RConfig
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.random.Random

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@RConfig(sdk = [34])
class RendererSnapshotTest {
    private val w = 540
    private val h = 1200

    private fun render(game: Game, name: String, paused: Boolean = false): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        Renderer().draw(Canvas(bmp), game, Viewport(w, h), paused)
        val dir = File("build/snapshots").apply { mkdirs() }
        File(dir, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return bmp
    }

    @Test
    fun title_drawsSomething() {
        val bmp = render(Game(Random(3)), "title")
        val bg = bmp.getPixel(2, 2)
        val centre = (0 until w).count { bmp.getPixel(it, h / 4) != bg }
        assertNotEquals(0, centre)
    }

    @Test
    fun playing_drawsDronesAtTheirPositions() {
        val g = Game(Random(3))
        g.startGame()
        g.press()
        repeat(150) { g.moveBy(0.6f); g.update(1f / 60f) }
        val bmp = render(g, "play")
        val vp = Viewport(w, h)
        val f = g.formation
        val px = (vp.offsetX + f.x(0) * vp.scale).toInt()
        val py = (vp.offsetY + f.y(Config.ROWS - 1) * vp.scale).toInt()
        // Some pixel in the drone's box differs from the background.
        val bg = bmp.getPixel(2, 2)
        val r = (Config.ENEMY_W / 2 * vp.scale).toInt()
        val lit = (-r..r).any { dx -> (-r..r).any { dy -> bmp.getPixel(px + dx, py + dy) != bg } }
        assert(lit)
        render(g, "paused", paused = true)
    }

    @Test
    fun landscapeTablet_keepsWholeFieldOnScreen() {
        // Android 16+ may ignore the portrait lock on large screens; the field must still fit.
        val g = Game(Random(3))
        g.startGame()
        val lw = 1280
        val lh = 800
        val bmp = Bitmap.createBitmap(lw, lh, Bitmap.Config.ARGB_8888)
        val vp = Viewport(lw, lh)
        Renderer().draw(Canvas(bmp), g, vp, false)
        File("build/snapshots/landscape.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        assert(vp.offsetY + Config.H * vp.scale <= lh + 0.5f)
        val px = (vp.offsetX + g.player.x * vp.scale).toInt()
        val py = (vp.offsetY + Config.PLAYER_Y * vp.scale).toInt()
        assertNotEquals(bmp.getPixel(2, 2), bmp.getPixel(px, py))
    }

    @Test
    fun gameOver_rendersOverlay() {
        val g = Game(Random(3))
        g.startGame()
        g.formation.originY = Config.INVASION_Y
        g.update(1f / 60f)
        render(g, "gameover")
    }
}
