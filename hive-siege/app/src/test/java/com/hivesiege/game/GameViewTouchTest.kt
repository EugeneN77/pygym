package com.hivesiege.game

import android.view.MotionEvent
import com.hivesiege.game.engine.Config
import com.hivesiege.game.engine.Game
import com.hivesiege.game.engine.GameState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as RConfig
import kotlin.random.Random

@RunWith(RobolectricTestRunner::class)
@RConfig(sdk = [34])
class GameViewTouchTest {
    private val dt = 1f / 60f

    private fun setup(): Pair<GameView, Game> {
        val g = Game(Random(1))
        val v = GameView(RuntimeEnvironment.getApplication(), g, null, null)
        v.layout(0, 0, 1080, 2400)
        return v to g
    }

    private fun touch(v: GameView, action: Int, x: Float) {
        val e = MotionEvent.obtain(0L, 0L, action, x, 2000f, 0)
        v.onTouchEvent(e)
        e.recycle()
    }

    @Test
    fun tapOnTitle_startsGame() {
        val (v, g) = setup()
        touch(v, MotionEvent.ACTION_DOWN, 500f)
        assertEquals(GameState.PLAYING, g.state)
    }

    @Test
    fun drag_movesShipByScaledDistance() {
        val (v, g) = setup()
        touch(v, MotionEvent.ACTION_DOWN, 500f)
        val x0 = g.player.x
        touch(v, MotionEvent.ACTION_MOVE, 600f)
        val scale = Viewport(1080, 2400).scale
        assertEquals(x0 + 100f / scale * GameView.DRAG_GAIN, g.player.x, 1e-3f)
        assertTrue(g.player.x <= Config.W)
    }

    @Test
    fun cancel_stopsAutoFire() {
        val (v, g) = setup()
        touch(v, MotionEvent.ACTION_DOWN, 500f)
        touch(v, MotionEvent.ACTION_CANCEL, 500f)
        repeat(5) { g.update(dt) }
        assertEquals(0, g.playerShots.size)
    }

    @Test
    fun tapWhilePaused_resumesWithoutFiring() {
        val (v, g) = setup()
        g.startGame()
        v.onHostPause()
        assertTrue(v.paused)
        touch(v, MotionEvent.ACTION_DOWN, 500f)
        assertFalse(v.paused)
        repeat(5) { g.update(dt) }
        assertEquals(0, g.playerShots.size)
        touch(v, MotionEvent.ACTION_UP, 500f)
    }

    @Test
    fun back_duringPlay_pausesInsteadOfExiting() {
        val (v, g) = setup()
        g.startGame()
        assertTrue("back is consumed while playing", v.handleBack())
        assertTrue(v.paused)
        assertFalse("second back exits", v.handleBack())
    }

    @Test
    fun back_onTitle_exits() {
        val (v, _) = setup()
        assertFalse(v.handleBack())
    }

    @Test
    fun thumbZone_isExcludedFromEdgeBackGesture() {
        val (v, _) = setup()
        val rects = v.gestureExclusion()
        assertTrue(rects.isNotEmpty())
        assertEquals(2400, rects[0].bottom)
        assertEquals(0, rects[0].left)
        assertEquals(1080, rects[0].right)
    }
}
