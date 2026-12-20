package com.pygym.spirewarden

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.WindowInsets
import com.pygym.spirewarden.core.Game
import com.pygym.spirewarden.core.Key
import com.pygym.spirewarden.core.Phase
import kotlin.math.min

/**
 * Hosts the game on a SurfaceView. Input from the UI thread is queued and applied on the
 * game thread, which also runs update/draw. The playfield is scaled to fit inside the
 * display-cutout safe area.
 */
@SuppressLint("ViewConstructor")
class GameView(context: Context, private val game: Game) : SurfaceView(context), SurfaceHolder.Callback, Runnable {

    private sealed interface Ev {
        data class Down(val id: Int, val x: Float, val y: Float) : Ev
        data class Move(val id: Int, val x: Float, val y: Float) : Ev
        data class Up(val id: Int) : Ev
        data object Cancel : Ev
        data class KeyDown(val key: Key) : Ev
        data class KeyUp(val key: Key) : Ev
        data object Pause : Ev
        data object Back : Ev
        data class Resize(val viewH: Float) : Ev
    }

    private val gfx = AndroidGfx()
    private val events = ArrayList<Ev>()
    private val drained = ArrayList<Ev>()

    private var thread: Thread? = null
    @Volatile private var running = false
    private var surfaceReady = false
    private var resumed = false

    @Volatile private var scale = 1f
    @Volatile private var offX = 0f
    @Volatile private var offY = 0f
    @Volatile private var viewH = 640f
    private var insetTop = 0
    private var insetBottom = 0

    init {
        holder.addCallback(this)
        isFocusable = true
        isFocusableInTouchMode = true
        keepScreenOn = true
    }

    // ---------------------------------------------------------------- lifecycle

    fun resume() {
        resumed = true
        startLoop()
    }

    fun pause() {
        resumed = false
        stopLoop()
        game.pause() // safe: the game thread has stopped
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        surfaceReady = true
        startLoop()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        layoutPlayfield(width, height)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        surfaceReady = false
        stopLoop()
    }

    private fun startLoop() {
        if (!resumed || !surfaceReady || running) return
        running = true
        thread = Thread(this, "game-loop").also { it.start() }
    }

    private fun stopLoop() {
        running = false
        val t = thread ?: return
        thread = null
        var joined = false
        while (!joined) {
            try {
                t.join()
                joined = true
            } catch (_: InterruptedException) {
            }
        }
    }

    override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
        if (Build.VERSION.SDK_INT >= 28) {
            val cutout = insets.displayCutout
            insetTop = cutout?.safeInsetTop ?: 0
            insetBottom = cutout?.safeInsetBottom ?: 0
            if (width > 0 && height > 0) layoutPlayfield(width, height)
        }
        return super.onApplyWindowInsets(insets)
    }

    private fun layoutPlayfield(width: Int, height: Int) {
        val availH = (height - insetTop - insetBottom).toFloat()
        val h = (Game.W * availH / width).coerceIn(560f, 800f)
        val s = min(width / Game.W, availH / h)
        scale = s
        viewH = h
        offX = (width - Game.W * s) / 2f
        offY = insetTop + (availH - h * s) / 2f
        post(Ev.Resize(h))
    }

    // ---------------------------------------------------------------- input

    private fun post(e: Ev) {
        synchronized(events) { events.add(e) }
    }

    private fun gx(x: Float) = (x - offX) / scale
    private fun gy(y: Float) = (y - offY) / scale

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = ev.actionIndex
                post(Ev.Down(ev.getPointerId(i), gx(ev.getX(i)), gy(ev.getY(i))))
            }
            MotionEvent.ACTION_MOVE -> {
                for (i in 0 until ev.pointerCount) {
                    post(Ev.Move(ev.getPointerId(i), gx(ev.getX(i)), gy(ev.getY(i))))
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> post(Ev.Up(ev.getPointerId(ev.actionIndex)))
            MotionEvent.ACTION_CANCEL -> post(Ev.Cancel)
        }
        return true
    }

    private fun mapKey(code: Int): Key? = when (code) {
        KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_A -> Key.LEFT
        KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_D -> Key.RIGHT
        KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER,
        KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_W -> Key.FIRE
        else -> null
    }

    /** Returns true when the key was used by the game. */
    fun handleKey(event: KeyEvent): Boolean {
        val key = mapKey(event.keyCode) ?: return false
        when (event.action) {
            KeyEvent.ACTION_DOWN -> if (event.repeatCount == 0) post(Ev.KeyDown(key))
            KeyEvent.ACTION_UP -> post(Ev.KeyUp(key))
        }
        return true
    }

    /** Back pressed: handled by the game unless it is on the title screen, where the app closes. */
    fun back(): Boolean {
        return if (game.phase != Phase.TITLE) {
            post(Ev.Back); true
        } else false
    }

    private fun drainInput() {
        synchronized(events) {
            drained.addAll(events)
            events.clear()
        }
        for (e in drained) {
            when (e) {
                is Ev.Down -> game.touchDown(e.id, e.x, e.y)
                is Ev.Move -> game.touchMove(e.id, e.x, e.y)
                is Ev.Up -> game.touchUp(e.id)
                Ev.Cancel -> game.touchCancelAll()
                is Ev.KeyDown -> game.keyDown(e.key)
                is Ev.KeyUp -> game.keyUp(e.key)
                Ev.Pause -> game.pause()
                Ev.Back -> game.back()
                is Ev.Resize -> game.setViewHeight(e.viewH)
            }
        }
        drained.clear()
    }

    // ---------------------------------------------------------------- loop

    override fun run() {
        var last = System.nanoTime()
        while (running) {
            val now = System.nanoTime()
            var dt = ((now - last) / 1_000_000_000f).coerceAtMost(0.1f)
            last = now
            drainInput()
            while (dt > 0f) {
                val step = min(dt, 1f / 60f)
                game.update(step)
                dt -= step
            }
            if (!render()) {
                try { Thread.sleep(16) } catch (_: InterruptedException) {}
            }
        }
    }

    private fun render(): Boolean {
        val surface = holder.surface
        if (!surface.isValid) return false
        val canvas = try {
            holder.lockHardwareCanvas()
        } catch (_: Exception) {
            null
        } ?: return false
        try {
            canvas.drawColor(Color.BLACK)
            canvas.save()
            canvas.translate(offX, offY)
            canvas.scale(scale, scale)
            canvas.clipRect(0f, 0f, Game.W, viewH)
            gfx.canvas = canvas
            game.draw(gfx)
            canvas.restore()
        } finally {
            gfx.canvas = null
            try { holder.unlockCanvasAndPost(canvas) } catch (_: Exception) {}
        }
        return true
    }
}
