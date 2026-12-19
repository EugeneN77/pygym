package com.example.snake

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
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

    private var activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
    private val root get() = activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0) as LinearLayout
    private val gameView get() = root.getChildAt(0) as GameView

    private fun views(group: ViewGroup = root): List<View> =
        (0 until group.childCount).map { group.getChildAt(it) }
            .flatMap { if (it is ViewGroup) listOf(it) + views(it) else listOf(it) }

    private inline fun <reified T : View> find(): T? = views().filterIsInstance<T>().firstOrNull()

    private fun touch(v: View, action: Int, x: Float, y: Float) {
        val t = SystemClock.uptimeMillis()
        val e = MotionEvent.obtain(t, t, action, x, y, 0)
        v.dispatchTouchEvent(e)
        e.recycle()
    }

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

    private fun Bitmap.count(color: Int, area: View? = null): Int {
        val top = area?.top ?: 0
        val h = area?.height ?: height
        val px = IntArray(width * h)
        getPixels(px, 0, width, 0, top, width, h)
        return px.count { it == color }
    }

    private val controls get() = root.getChildAt(1)

    @Test
    fun readyScreenShowsLcdSnakeAndKeypad() {
        val bmp = snapshot("1-ready")
        assertTrue("LCD background", bmp.count(GameView.LCD) > 100_000)
        assertTrue("ink pixels", bmp.count(GameView.INK) > 1_000)
        assertTrue("keypad keys", bmp.count(KeypadView.KEY, controls) > 10_000)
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

    @Test
    fun touchModeShowsPadNotKeysAndKeepsGameRunning() {
        gameView.primaryAction()
        idle(400)
        find<ModeSwitchView>()!!.select(ControlMode.TOUCH)
        val bmp = snapshot("5-touch-mode")
        assertTrue("keypad hidden", bmp.count(KeypadView.KEY, controls) < 100)
        assertTrue("pad surface", bmp.count(TouchpadView.PAD) > 10_000)
        assertEquals(State.RUNNING, gameView.game.state)
        assertEquals("TOUCH", activity.getSharedPreferences("snake", 0).getString("controls", null))
    }

    @Test
    fun touchpadSlideSteersSnake() {
        find<ModeSwitchView>()!!.select(ControlMode.TOUCH)
        idle(0) // lay out the newly shown pad
        val pad = find<TouchpadView>()!!
        assertTrue("pad laid out", pad.width > 0)
        val cx = pad.width / 2f
        val cy = pad.height / 2f
        touch(pad, MotionEvent.ACTION_DOWN, cx, cy)
        touch(pad, MotionEvent.ACTION_UP, cx, cy)        // tap starts the game
        assertEquals(State.RUNNING, gameView.game.state)
        val startY = gameView.game.snake.first().y
        touch(pad, MotionEvent.ACTION_DOWN, cx, cy)
        touch(pad, MotionEvent.ACTION_MOVE, cx + 40f, cy - 60f)
        touch(pad, MotionEvent.ACTION_MOVE, cx, cy - 120f) // slide up
        snapshot("6-touch-drag")
        idle(200)
        touch(pad, MotionEvent.ACTION_UP, cx, cy - 120f)   // lifting must not pause
        assertEquals(State.RUNNING, gameView.game.state)
        assertEquals(startY - 1, gameView.game.snake.first().y)
    }

    @Test
    fun savedModeIsRestoredOnLaunch() {
        RuntimeEnvironment.getApplication().getSharedPreferences("snake", 0)
            .edit().putString("controls", "TOUCH").commit()
        activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        assertEquals(View.GONE, find<KeypadView>()!!.visibility)
        assertEquals(View.VISIBLE, find<TouchpadView>()!!.visibility)
        assertEquals(ControlMode.TOUCH, find<ModeSwitchView>()!!.mode)
    }

    @Test
    fun stateCallbackFiresOnStartPauseAndDeath() {
        val seen = mutableListOf<State>()
        gameView.onStateChange = { seen += gameView.game.state }
        gameView.primaryAction()   // start
        gameView.primaryAction()   // pause
        gameView.primaryAction()   // resume
        idle(5_000)                // hits the wall
        assertEquals(listOf(State.RUNNING, State.PAUSED, State.RUNNING, State.OVER), seen)
    }

    @Test
    fun centreIconFollowsGameState() {
        val keypad = find<KeypadView>()!!
        assertEquals(CentreIcon.PLAY, keypad.shownIcon)
        gameView.primaryAction()
        assertEquals(CentreIcon.PAUSE, keypad.shownIcon)
        gameView.primaryAction()
        assertEquals(CentreIcon.PLAY, keypad.shownIcon)
    }

    @Test
    fun switchThumbSlidesToTouch() {
        val sw = find<ModeSwitchView>()!!
        assertEquals(0f, sw.thumbPosition, 0f)
        sw.select(ControlMode.TOUCH)
        assertEquals("animates rather than jumps", 0f, sw.thumbPosition, 0f)
        idle(400)
        assertEquals(1f, sw.thumbPosition, 0f)
    }

    @Test
    fun settingsScreenRenders() {
        gameView.openSettings(Settings())
        val bmp = snapshot("7-settings")
        assertTrue(gameView.menu != null)
        assertTrue("selected row bar", bmp.count(GameView.INK, gameView) > 20_000)
        assertTrue("lcd", bmp.count(GameView.LCD, gameView) > 100_000)
    }

    @Test
    fun tapOnValueStepsIt() {
        val changes = mutableListOf<Settings>()
        gameView.onMenuChange = { changes += it }
        gameView.openSettings(Settings())
        idle(0)
        val l = gameView.menuLayout
        val y = l.rowTop(0) + l.rowHeight / 2
        touch(gameView, MotionEvent.ACTION_DOWN, l.rowRight - 2, y)
        touch(gameView, MotionEvent.ACTION_UP, l.rowRight - 2, y)
        assertEquals(4, gameView.menu!!.draft.speed)
        assertEquals(4, changes.last().speed)
        // Tapping a label selects that row without changing it.
        val y2 = l.rowTop(1) + l.rowHeight / 2
        touch(gameView, MotionEvent.ACTION_DOWN, l.labelX + 2, y2)
        touch(gameView, MotionEvent.ACTION_UP, l.labelX + 2, y2)
        assertEquals(MenuRow.EDGES, gameView.menu!!.selected)
        assertEquals(Edges.WALLS, gameView.menu!!.draft.edges)
    }

    @Test
    fun directionsDriveTheMenuWhileOpen() {
        gameView.openSettings(Settings())
        gameView.turn(Dir.DOWN)
        gameView.turn(Dir.RIGHT)
        assertEquals(MenuRow.EDGES, gameView.menu!!.selected)
        assertEquals(Edges.WRAP, gameView.menu!!.draft.edges)
    }

    @Test
    fun settingsKeepGameInProgress() {
        gameView.primaryAction()
        idle(400)
        val snake = gameView.game.snake.toList()
        gameView.openSettings(Settings())
        assertEquals(State.PAUSED, gameView.game.state)
        idle(1_000)
        gameView.turn(Dir.RIGHT)
        val saved = gameView.closeSettings()
        assertEquals(4, saved!!.speed)
        assertEquals(null, gameView.menu)
        assertEquals(State.PAUSED, gameView.game.state)
        assertEquals(snake, gameView.game.snake)
    }
}
