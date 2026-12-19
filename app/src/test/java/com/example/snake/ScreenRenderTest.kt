package com.example.snake

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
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

/** Renders real screens on the JVM, checks behaviour and key colours, saves PNGs to build/screenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ScreenRenderTest {

    private val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("snake", 0)
    private var activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
    private val root get() = activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0) as ViewGroup
    private val gameView get() = find<GameView>()!!
    private val keypad get() = find<KeypadView>()!!
    private val touchpad get() = find<TouchpadView>()!!
    private val buttons get() = find<ButtonRowView>()!!
    private val controls get() = keypad.parent as View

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

    private fun tap(v: View, x: Float, y: Float) {
        touch(v, MotionEvent.ACTION_DOWN, x, y)
        touch(v, MotionEvent.ACTION_UP, x, y)
        idle(0)
    }

    private fun press(b: RowButton) = tap(buttons, buttons.centreX(b), buttons.height / 2f)

    private fun idle(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    private fun relaunch() {
        activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        idle(0)
    }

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
        val top = area?.let { IntArray(2).also { xy -> it.getLocationInWindow(xy) }[1] - IntArray(2).also { xy -> root.getLocationInWindow(xy) }[1] } ?: 0
        val h = area?.height ?: height
        val px = IntArray(width * h)
        getPixels(px, 0, width, 0, top, width, h)
        return px.count { it == color }
    }

    // ---- screens -----------------------------------------------------------------------

    @Test
    fun readyScreenShowsLcdSnakeAndKeypad() {
        val bmp = snapshot("1-ready")
        assertTrue("LCD background", bmp.count(GameView.LCD) > 100_000)
        assertTrue("ink pixels", bmp.count(GameView.INK) > 1_000)
        assertTrue("d-pad", bmp.count(KeypadView.KEY, controls) > 10_000)
    }

    @Test
    fun playingThenGameOverScreens() {
        press(RowButton.CENTRE)
        idle(900)
        gameView.turn(Dir.UP)
        idle(540)
        assertEquals(State.RUNNING, gameView.game.state)
        snapshot("2-playing")

        idle(5_000) // runs into the top wall, then the death blink finishes
        assertEquals(State.OVER, gameView.game.state)
        snapshot("3-game-over")

        press(RowButton.CENTRE)
        press(RowButton.CENTRE) // pause
        assertEquals(State.PAUSED, gameView.game.state)
        snapshot("4-paused")
    }

    @Test
    fun settingsScreenRenders() {
        gameView.openSettings(Settings())
        val bmp = snapshot("7-settings")
        assertNotNull(gameView.menu)
        assertTrue("selected row bar", bmp.count(GameView.INK, gameView) > 20_000)
        assertTrue("lcd", bmp.count(GameView.LCD, gameView) > 100_000)
    }

    // ---- settings screen ---------------------------------------------------------------

    @Test
    fun tapOnValueStepsIt() {
        val changes = mutableListOf<Settings>()
        gameView.onMenuChange = { changes += it }
        gameView.openSettings(Settings())
        idle(0)
        val l = gameView.menuLayout
        tap(gameView, l.rowRight - 2, l.rowTop(0) + l.rowHeight / 2)
        assertEquals(4, gameView.menu!!.draft.speed)
        assertEquals(4, changes.last().speed)
        // Tapping a label selects that row without changing it.
        tap(gameView, l.labelX + 2, l.rowTop(1) + l.rowHeight / 2)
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
        assertNull(gameView.menu)
        assertEquals(State.PAUSED, gameView.game.state)
        assertEquals(snake, gameView.game.snake)
    }

    @Test
    fun gearOpensSettingsAndDoneSaves() {
        press(RowButton.RIGHT)
        assertNotNull(gameView.menu)
        gameView.turn(Dir.RIGHT)                       // speed 4
        gameView.turn(Dir.DOWN); gameView.turn(Dir.RIGHT) // wrap
        press(RowButton.CENTRE)
        assertNull(gameView.menu)
        assertEquals(4, gameView.game.speed)
        assertTrue(gameView.game.wrap)
        assertEquals(4, prefs.getInt("speed", 0))
        assertTrue(prefs.getBoolean("wrap", false))
    }

    @Test
    fun cancelRevertsControls() {
        press(RowButton.RIGHT)
        repeat(3) { gameView.turn(Dir.DOWN) }
        gameView.turn(Dir.RIGHT)                       // controls -> TOUCH, shown live
        idle(0)
        assertEquals(View.VISIBLE, touchpad.visibility)
        press(RowButton.RIGHT)                         // ✕
        assertNull(gameView.menu)
        assertEquals(View.VISIBLE, keypad.visibility)
        assertEquals(View.GONE, touchpad.visibility)
        assertTrue(prefs.getString("controls", "DPAD") != "TOUCH")
    }

    @Test
    fun keypadCentreActsAsDone() {
        press(RowButton.RIGHT)
        gameView.turn(Dir.RIGHT)
        keypad.onKey!!.invoke(null)
        assertNull(gameView.menu)
        assertEquals(4, prefs.getInt("speed", 0))
    }

    @Test
    fun touchModeShowsPadNotKeysAndKeepsGameRunning() {
        press(RowButton.CENTRE)
        idle(400)
        val snake = gameView.game.snake.toList()
        press(RowButton.RIGHT)
        repeat(3) { gameView.turn(Dir.DOWN) }
        gameView.turn(Dir.RIGHT)
        press(RowButton.CENTRE)
        val bmp = snapshot("5-touch-mode")
        assertTrue("keypad hidden", bmp.count(KeypadView.KEY, controls) < 100)
        assertTrue("pad surface", bmp.count(TouchpadView.PAD, controls) > 10_000)
        assertEquals(snake, gameView.game.snake)
        assertEquals("TOUCH", prefs.getString("controls", null))
    }

    // ---- sound -------------------------------------------------------------------------

    @Test
    fun soundButtonPersists() {
        press(RowButton.LEFT)
        assertEquals(false, prefs.getBoolean("sound", true))
        press(RowButton.LEFT)
        assertEquals(true, prefs.getBoolean("sound", false))
    }

    @Test
    fun doneKeepsSoundToggledDuringMenu() {
        press(RowButton.RIGHT)
        press(RowButton.LEFT)                          // sound off while menu open
        press(RowButton.CENTRE)                        // DONE
        assertEquals(false, prefs.getBoolean("sound", true))
        assertEquals(Glyph.SOUND_OFF, buttons.labels.left)
    }

    @Test
    fun buttonLabelsFollowState() {
        assertEquals("PLAY", buttons.labels.centreText)
        press(RowButton.CENTRE)
        assertEquals("PAUSE", buttons.labels.centreText)
        press(RowButton.RIGHT)
        assertEquals("DONE", buttons.labels.centreText)
        assertEquals(Glyph.CLOSE, buttons.labels.right)
    }

    // ---- touch pad ---------------------------------------------------------------------

    @Test
    fun touchpadSlideSteersSnake() {
        prefs.edit().putString("controls", "TOUCH").commit()
        relaunch()
        val pad = touchpad
        assertTrue("pad laid out", pad.width > 0)
        val cx = pad.width / 2f
        val cy = pad.height / 2f
        tap(pad, cx, cy)                                   // tap starts the game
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
    fun savedSettingsAreRestoredOnLaunch() {
        SettingsStore(prefs).save(Settings(speed = 2, edges = Edges.WRAP, controls = ControlMode.TOUCH))
        relaunch()
        assertEquals(View.GONE, keypad.visibility)
        assertEquals(View.VISIBLE, touchpad.visibility)
        assertEquals(2, gameView.game.speed)
        assertTrue(gameView.game.wrap)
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
}
