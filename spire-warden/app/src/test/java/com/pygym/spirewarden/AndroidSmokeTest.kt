package com.pygym.spirewarden

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.ViewGroup
import com.pygym.spirewarden.core.Game
import com.pygym.spirewarden.core.Host
import com.pygym.spirewarden.core.Phase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.io.FileOutputStream

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AndroidSmokeTest {

    @Test
    @Config(sdk = [29, 35])
    fun activityRunsThroughItsLifecycle() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        val content = activity.findViewById<ViewGroup>(android.R.id.content)
        val view = content.getChildAt(0)
        assertTrue(view is GameView)
        view as GameView

        val now = SystemClock.uptimeMillis()
        view.dispatchTouchEvent(MotionEvent.obtain(now, now, MotionEvent.ACTION_DOWN, 200f, 900f, 0))
        view.dispatchTouchEvent(MotionEvent.obtain(now, now + 16, MotionEvent.ACTION_MOVE, 260f, 900f, 0))
        view.dispatchTouchEvent(MotionEvent.obtain(now, now + 32, MotionEvent.ACTION_UP, 260f, 900f, 0))
        activity.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_LEFT))
        activity.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DPAD_LEFT))

        controller.pause().resume().pause().stop().destroy()
    }

    @Test
    @Config(sdk = [35])
    fun androidCanvasRendersTheGame() {
        val game = Game(object : Host {}, 5)
        game.setViewHeight(760f)
        game.startGame()
        repeat(240) { game.update(1f / 60f) }
        assertEquals(Phase.PLAYING, game.phase)

        val bmp = Bitmap.createBitmap(720, 1520, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        canvas.scale(2f, 2f)
        val gfx = AndroidGfx().apply { this.canvas = canvas }
        game.draw(gfx)

        val dir = File("build/screenshots").apply { mkdirs() }
        FileOutputStream(File(dir, "android_canvas.png")).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }

        // Sky is not black, and the warden's purple robe is drawn near the bottom center.
        val sky = bmp.getPixel(20, 600)
        assertTrue("sky should be drawn", (sky and 0xFFFFFF) != 0)
        var robe = false
        for (x in 300..420) for (y in (2 * (760 - 70) - 20)..(2 * (760 - 70) + 30)) {
            val p = bmp.getPixel(x, y)
            if ((p shr 16 and 0xFF) in 80..100 && (p shr 8 and 0xFF) in 55..75 && (p and 0xFF) in 165..185) robe = true
        }
        assertTrue("warden should be drawn", robe)
    }
}
