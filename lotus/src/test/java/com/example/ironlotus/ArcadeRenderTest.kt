package com.example.ironlotus

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowChoreographer
import java.io.File

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w891dp-h411dp-land-xxhdpi")
class ArcadeRenderTest {
    private val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("ironlotus", 0)

    /** The view re-posts a frame callback every vsync; tests step it explicitly with advance() instead. */
    @Before
    fun pauseFrames() = ShadowChoreographer.setPaused(true)

    private fun launch(): Pair<MainActivity, ArcadeView> {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        shadowOf(Looper.getMainLooper()).idle()
        val root = a.findViewById<ViewGroup>(android.R.id.content)
        val v = root.getChildAt(0) as ArcadeView
        layOut(v)
        return a to v
    }

    /** Frames are paused, so no layout pass runs: size the view to the whole display by hand. */
    private fun layOut(v: ArcadeView) {
        val dm = v.resources.displayMetrics
        v.measure(
            View.MeasureSpec.makeMeasureSpec(dm.widthPixels, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(dm.heightPixels, View.MeasureSpec.EXACTLY),
        )
        v.layout(0, 0, dm.widthPixels, dm.heightPixels)
    }

    private fun touch(v: ArcadeView, action: Int, x: Float, y: Float) {
        val t = SystemClock.uptimeMillis()
        val e = MotionEvent.obtain(t, t, action, x, y, 0)
        v.dispatchTouchEvent(e)
        e.recycle()
    }

    private fun shot(v: ArcadeView, name: String) {
        val bmp = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(bmp))
        val dir = File("build/screenshots").apply { mkdirs() }
        File(dir, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test
    fun launchesOnTitleWithSavedHi() {
        prefs.edit().putInt("hi", 7700).commit()
        val (_, v) = launch()
        assertTrue(v.width > v.height)
        assertEquals(Phase.TITLE, v.game.phase)
        assertEquals(7700, v.game.hi)
        v.advance(1)
        shot(v, "device_title")
    }

    @Test
    fun touchingPunchStartsAndFightRenders() {
        val (_, v) = launch()
        val c = v.controls!!
        touch(v, MotionEvent.ACTION_DOWN, c.punch.x, c.punch.y)
        v.advance(1)
        touch(v, MotionEvent.ACTION_UP, c.punch.x, c.punch.y)
        assertEquals(Phase.INTRO, v.game.phase)
        v.advance(INTRO_FRAMES + 30)
        assertEquals(Phase.FIGHT, v.game.phase)
        touch(v, MotionEvent.ACTION_DOWN, c.pad.x + c.pad.r * 0.8f, c.pad.y)
        v.advance(20)
        assertTrue(v.game.match!!.player.x > 70f)
        shot(v, "device_fight")
        touch(v, MotionEvent.ACTION_UP, c.pad.x + c.pad.r * 0.8f, c.pad.y)
    }

    @Test
    fun keyboardPlays() {
        val (a, v) = launch()
        a.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_J))
        v.advance(1)
        a.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_J))
        assertEquals(Phase.INTRO, v.game.phase)
    }

    @Test
    fun hiIsSavedOnPause() {
        prefs.edit().clear().commit()
        val ctl = Robolectric.buildActivity(MainActivity::class.java).setup()
        val v = ctl.get().findViewById<ViewGroup>(android.R.id.content).getChildAt(0) as ArcadeView
        layOut(v)
        v.game.step(Input(punch = true))
        v.advance(INTRO_FRAMES + 2)
        // Sweeps can be guarded but never parried; keep trying until one lands.
        repeat(15) {
            if (v.game.hi > 0 || v.game.phase != Phase.FIGHT) return@repeat
            val m = v.game.match!!
            m.enemy.x = m.player.x + 22f
            v.game.step(Input(v = -1, kick = true))
            v.advance(30)
        }
        assertTrue(v.game.hi > 0)
        ctl.pause()
        assertEquals(v.game.hi, prefs.getInt("hi", -1))
    }
}
