package com.example.snake

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration

/** Renders real screens on the JVM, checks key colours, and saves PNGs to build/screenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ScreenRenderTest {

    private val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
    private val root get() = activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0) as LinearLayout
    private val gameView get() = root.getChildAt(0) as GameView

    private fun idle(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    private fun snapshot(name: String): Bitmap {
        idle(0)
        val v: View = root
        val bmp = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(bmp))
        File("build/screenshots").apply { mkdirs() }.resolve("$name.png").outputStream().use {
            bmp.compress(Bitmap.CompressFormat.PNG, 100, it)
        }
        return bmp
    }

    private fun Bitmap.count(color: Int): Int {
        val px = IntArray(width * height)
        getPixels(px, 0, width, 0, 0, width, height)
        return px.count { it == color }
    }

    @Test
    fun readyScreenShowsLcdSnakeAndKeypad() {
        val bmp = snapshot("1-ready")
        assertTrue("LCD background", bmp.count(GameView.LCD) > 100_000)
        assertTrue("ink pixels", bmp.count(GameView.INK) > 1_000)
        assertTrue("keypad keys", bmp.count(KeypadView.KEY) > 10_000)
    }

    @Test
    fun playingThenGameOverScreens() {
        gameView.primaryAction()
        idle(900)
        gameView.turn(Dir.UP)
        idle(540)
        assertEquals(State.RUNNING, gameView.game.state)
        snapshot("2-playing")

        idle(5_000) // runs into the top wall, then the death blink finishes
        assertEquals(State.OVER, gameView.game.state)
        snapshot("3-game-over")

        gameView.primaryAction()
        gameView.primaryAction() // pause
        assertEquals(State.PAUSED, gameView.game.state)
        snapshot("4-paused")
    }
}
