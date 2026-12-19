package com.example.ironlotus

import android.annotation.SuppressLint
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.view.Choreographer
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import kotlin.random.Random

/** Runs the game at a fixed 60 steps a second, draws the scaled pixel screen and the touch controls. */
@SuppressLint("ViewConstructor")
class ArcadeView(context: Context, private val prefs: SharedPreferences) : View(context), Choreographer.FrameCallback {
    val game = Game(Random(System.nanoTime()), prefs.getInt(KEY_HI, 0))
    var controls: Controls? = null
        private set

    private val renderer = Renderer()
    private val bitmap = Bitmap.createBitmap(SCREEN_W, SCREEN_H, Bitmap.Config.ARGB_8888)
    private val src = Rect(0, 0, SCREEN_W, SCREEN_H)
    private val dst = RectF()
    private val sfx = Sfx()
    private val pointers = HashMap<Int, Pt>()
    private val keys = HashSet<Int>()
    private var savedHi = game.hi
    private var running = false
    private var lastNanos = 0L
    private var pending = 0.0
    private var lastInput = Input.NONE

    private val pixelPaint = Paint().apply { isFilterBitmap = false; isAntiAlias = false }
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0x66FFFFFF }
    private val well = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x33000000 }
    private val knob = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x88FFFFFF.toInt() }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val label = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }

    init {
        isFocusable = true
        render()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val c = Controls(w, h, resources.displayMetrics.density)
        controls = c
        dst.set(c.game.left, c.game.top, c.game.right, c.game.bottom)
        ring.strokeWidth = c.pad.r * 0.06f
        label.textSize = c.punch.r * 0.42f
    }

    fun start() {
        if (running) return
        running = true
        lastNanos = 0L
        Choreographer.getInstance().postFrameCallback(this)
    }

    fun stop() {
        running = false
        Choreographer.getInstance().removeFrameCallback(this)
        pointers.clear()
        keys.clear()
        saveHi()
    }

    fun release() = sfx.release()

    override fun doFrame(frameTimeNanos: Long) {
        if (!running) return
        if (lastNanos != 0L) {
            pending = (pending + (frameTimeNanos - lastNanos) / 1e9).coerceAtMost(MAX_CATCH_UP)
            var steps = 0
            while (pending >= STEP) {
                pending -= STEP
                steps++
            }
            if (steps > 0) advance(steps)
        }
        lastNanos = frameTimeNanos
        Choreographer.getInstance().postFrameCallback(this)
    }

    /** Runs [steps] game steps with the current controls, then redraws. */
    fun advance(steps: Int) {
        repeat(steps) {
            val input = currentInput()
            lastInput = input
            game.step(input)
            renderer.update(game)
            sfx.play(game.cues)
        }
        if (game.phase == Phase.GAME_OVER || game.phase == Phase.RESULT) saveHi()
        render()
    }

    private fun render() {
        val pix = renderer.draw(game)
        bitmap.setPixels(pix.px, 0, SCREEN_W, 0, 0, SCREEN_W, SCREEN_H)
        invalidate()
    }

    private fun saveHi() {
        if (game.hi > savedHi) {
            savedHi = game.hi
            prefs.edit().putInt(KEY_HI, savedHi).apply()
        }
    }

    private fun currentInput(): Input {
        val c = controls
        val touch = c?.read(pointers.values) ?: Input.NONE
        val menu = game.phase == Phase.TITLE || game.phase == Phase.GAME_OVER || game.phase == Phase.ENDING
        val tap = menu && c != null && c.tapped(pointers.values)
        val kh = (if (keys.any { it in RIGHT }) 1 else 0) - (if (keys.any { it in LEFT }) 1 else 0)
        val kv = (if (keys.any { it in UP }) 1 else 0) - (if (keys.any { it in DOWN }) 1 else 0)
        return Input(
            h = if (touch.h != 0) touch.h else kh,
            v = if (touch.v != 0) touch.v else kv,
            punch = touch.punch || tap || keys.any { it in PUNCH },
            kick = touch.kick || keys.any { it in KICK },
        )
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_MOVE -> track(e)
            MotionEvent.ACTION_POINTER_UP -> {
                track(e)
                pointers.remove(e.getPointerId(e.actionIndex))
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> pointers.clear()
        }
        return true
    }

    private fun track(e: MotionEvent) {
        for (i in 0 until e.pointerCount) pointers[e.getPointerId(i)] = Pt(e.getX(i), e.getY(i))
    }

    /** Handles hardware keys; returns false for keys the game does not use (such as Back). */
    fun onKey(e: KeyEvent): Boolean {
        val code = e.keyCode
        if (code !in ALL) return false
        when (e.action) {
            KeyEvent.ACTION_DOWN -> keys += code
            KeyEvent.ACTION_UP -> keys -= code
        }
        return true
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(Color.BLACK)
        canvas.drawBitmap(bitmap, src, dst, pixelPaint)
        val c = controls ?: return
        val p = c.pad
        canvas.drawCircle(p.x, p.y, p.r, well)
        canvas.drawCircle(p.x, p.y, p.r, ring)
        val off = p.r * 0.45f
        canvas.drawCircle(p.x + lastInput.h * off, p.y - lastInput.v * off, p.r * 0.32f, knob)
        button(canvas, c.punch, "P", 0xFFE0503A.toInt(), lastInput.punch)
        button(canvas, c.kick, "K", 0xFF3A78E0.toInt(), lastInput.kick)
    }

    private fun button(canvas: Canvas, b: Circle, text: String, color: Int, down: Boolean) {
        fill.color = color
        fill.alpha = if (down) 230 else 150
        canvas.drawCircle(b.x, b.y, b.r * if (down) 0.94f else 1f, fill)
        canvas.drawCircle(b.x, b.y, b.r, ring)
        canvas.drawText(text, b.x, b.y + label.textSize * 0.35f, label)
    }

    private companion object {
        const val KEY_HI = "hi"
        const val STEP = 1.0 / FPS
        const val MAX_CATCH_UP = 0.1
        val LEFT = setOf(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_A)
        val RIGHT = setOf(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_D)
        val UP = setOf(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_W)
        val DOWN = setOf(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_S)
        val PUNCH = setOf(
            KeyEvent.KEYCODE_J, KeyEvent.KEYCODE_Z, KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_X,
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_BUTTON_START,
        )
        val KICK = setOf(KeyEvent.KEYCODE_K, KeyEvent.KEYCODE_X, KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_Y)
        val ALL = LEFT + RIGHT + UP + DOWN + PUNCH + KICK
    }
}
