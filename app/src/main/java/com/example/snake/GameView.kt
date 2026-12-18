package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** Draws the monochrome LCD, runs the game clock and turns swipes/taps into moves. */
class GameView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    val game = SnakeGame()

    var highScore = 0
        set(value) {
            field = value
            invalidate()
        }

    /** Called once when a game ends, with the final score. */
    var onGameOver: ((score: Int) -> Unit)? = null

    /** Called whenever [SnakeGame.state] changes because of this view (start, pause, resume, death). */
    var onStateChange: (() -> Unit)? = null

    private val density = resources.displayMetrics.density
    private val swipe = SwipeTracker(threshold = 24 * density)

    private val casePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.HIGHLIGHT; style = Paint.Style.STROKE; strokeWidth = density
    }
    private val screenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = LCD }
    private val innerShadowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glarePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val lcdPaint = Paint().apply { color = LCD }
    private val inkPaint = Paint().apply { color = INK }
    private val ghostPaint = Paint().apply { color = GHOST }
    private val framePaint = Paint().apply { color = INK; style = Paint.Style.STROKE }
    private val rect = RectF()

    // Layout, recomputed in onSizeChanged.
    private var cell = 1f
    private var lcdLeft = 0f
    private var lcdTop = 0f
    private var fieldLeft = 0f
    private var fieldTop = 0f

    private var diedAt = 0L
    private var newRecord = false


    private val stepper = object : Runnable {
        override fun run() {
            if (game.state != State.RUNNING) return
            game.tick()
            if (game.state == State.OVER) endGame() else postDelayed(this, game.tickMillis())
            invalidate()
        }
    }

    private val blinker = object : Runnable {
        override fun run() {
            invalidate()
            if (sinceDeath() < BLINK_MS) postDelayed(this, BLINK_STEP_MS)
        }
    }

    init {
        contentDescription = "Snake game screen"
    }

    // ---- control -------------------------------------------------------------------------

    fun turn(dir: Dir) = game.turn(dir)

    /** Tap / centre key: start, restart, pause or resume depending on state. */
    fun primaryAction() {
        when (game.state) {
            State.READY -> run()
            State.OVER -> if (sinceDeath() >= BLINK_MS) run()
            State.RUNNING -> pause()
            State.PAUSED -> {
                game.togglePause()
                schedule()
                onStateChange?.invoke()
            }
        }
        invalidate()
    }

    fun pause() {
        val wasRunning = game.state == State.RUNNING
        game.pause()
        removeCallbacks(stepper)
        invalidate()
        if (wasRunning) onStateChange?.invoke()
    }

    private fun run() {
        newRecord = false
        game.start()
        schedule()
        onStateChange?.invoke()
    }

    private fun schedule() {
        removeCallbacks(stepper)
        postDelayed(stepper, game.tickMillis())
    }

    private fun endGame() {
        diedAt = SystemClock.uptimeMillis()
        newRecord = game.score > highScore
        onGameOver?.invoke(game.score)
        onStateChange?.invoke()
        removeCallbacks(blinker)
        post(blinker)
    }

    private fun sinceDeath() = SystemClock.uptimeMillis() - diedAt

    override fun onDetachedFromWindow() {
        removeCallbacks(stepper)
        removeCallbacks(blinker)
        super.onDetachedFromWindow()
    }

    // ---- input ---------------------------------------------------------------------------

    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> swipe.down(e.x, e.y)
            MotionEvent.ACTION_MOVE -> swipe.move(e.x, e.y)?.let(::turn)
            MotionEvent.ACTION_UP -> if (swipe.up()) performClick()
        }
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        primaryAction()
        return true
    }

    // ---- layout --------------------------------------------------------------------------

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val pad = BEZEL_DP * density
        val availW = w - paddingLeft - paddingRight - 2 * pad
        val availH = h - paddingTop - paddingBottom - 2 * pad
        // LCD is (cols + 2) x (rows + 6) cells: margins, a header row for the score, the field.
        cell = max(1f, floor(min(availW / (game.cols + 2), availH / (game.rows + 6))))
        val lcdW = cell * (game.cols + 2)
        val lcdH = cell * (game.rows + 6)
        lcdLeft = floor(paddingLeft + (w - paddingLeft - paddingRight - lcdW) / 2)
        lcdTop = floor(paddingTop + (h - paddingTop - paddingBottom - lcdH) / 2)
        fieldLeft = lcdLeft + cell
        fieldTop = lcdTop + cell * 5
        framePaint.strokeWidth = max(1f, floor(cell / 5))

        val lcdBottom = lcdTop + lcdH
        casePaint.shader = LinearGradient(
            0f, lcdTop - pad, 0f, lcdBottom + pad, CASE_TOP, CASE_BOTTOM, Shader.TileMode.CLAMP,
        )
        innerShadowPaint.shader = LinearGradient(
            0f, lcdTop, 0f, lcdTop + 10 * density, 0x30000000, 0, Shader.TileMode.CLAMP,
        )
        glarePaint.shader = LinearGradient(
            lcdLeft, lcdTop, lcdLeft + lcdW * 0.6f, lcdTop + lcdH * 0.6f,
            0x1AFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP,
        )
    }

    // ---- drawing -------------------------------------------------------------------------

    override fun onDraw(canvas: Canvas) {
        val pad = BEZEL_DP * density
        val lcdW = cell * (game.cols + 2)
        val lcdH = cell * (game.rows + 6)

        // Case: soft shadow, gradient body, thin highlight edge.
        val caseRadius = CASE_RADIUS_DP * density
        rect.set(lcdLeft - pad, lcdTop - pad, lcdLeft + lcdW + pad, lcdTop + lcdH + pad)
        Chrome.drawShadow(canvas, rect, caseRadius, density)
        canvas.drawRoundRect(rect, caseRadius, caseRadius, casePaint)
        rect.inset(density / 2, density / 2)
        canvas.drawRoundRect(rect, caseRadius, caseRadius, edgePaint)

        // LCD glass.
        val lcdRadius = LCD_RADIUS_DP * density
        rect.set(lcdLeft, lcdTop, lcdLeft + lcdW, lcdTop + lcdH)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, screenPaint)

        drawHeader(canvas)

        // Field frame.
        val inset = cell * 0.4f
        canvas.drawRect(
            fieldLeft - inset, fieldTop - inset,
            fieldLeft + game.cols * cell + inset, fieldTop + game.rows * cell + inset,
            framePaint,
        )

        // Unlit pixels give the faint LCD grid.
        for (y in 0 until game.rows) for (x in 0 until game.cols) drawCell(canvas, x, y, ghostPaint)

        game.food?.let { drawFood(canvas, it) }

        val blinking = game.state == State.OVER && sinceDeath() < BLINK_MS
        val snakeVisible = !blinking || (sinceDeath() / BLINK_STEP_MS) % 2 == 1L
        if (snakeVisible) for (c in game.snake) drawCell(canvas, c.x, c.y, inkPaint)

        when (game.state) {
            State.READY -> drawMessage(canvas, "SNAKE", "TAP TO PLAY", "SWIPE TO STEER")
            State.PAUSED -> drawMessage(canvas, "PAUSED", "TAP TO RESUME")
            State.OVER -> if (!blinking) {
                val record = if (newRecord && game.score > 0) "NEW HIGH SCORE" else null
                drawMessage(canvas, "GAME OVER", "SCORE ${game.score}", record, "TAP TO PLAY")
            }
            State.RUNNING -> Unit
        }

        // Inner shadow along the top edge and a faint glare, as if under glass.
        rect.set(lcdLeft, lcdTop, lcdLeft + lcdW, lcdTop + lcdH)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, innerShadowPaint)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, glarePaint)
    }

    private fun drawHeader(canvas: Canvas) {
        val score = "%04d".format(game.score)
        val hi = "HI %04d".format(max(highScore, game.score))
        val fieldW = game.cols * cell
        val px = headerPx(cell, fieldW, score, hi)
        val y = lcdTop + cell + (cell * 3 - PixelFont.HEIGHT * px) / 2
        PixelFont.draw(canvas, score, fieldLeft, y, px, inkPaint)
        val right = fieldLeft + fieldW
        PixelFont.draw(canvas, hi, right - PixelFont.width(hi, px), y, px, inkPaint)
    }

    private fun drawCell(canvas: Canvas, x: Int, y: Int, paint: Paint) {
        val gap = max(1f, floor(cell / 10))
        val l = fieldLeft + x * cell
        val t = fieldTop + y * cell
        canvas.drawRect(l + gap, t + gap, l + cell - gap, t + cell - gap, paint)
    }

    /** Food is four dots in a diamond, like the old phones. */
    private fun drawFood(canvas: Canvas, c: Cell) {
        val s = cell / 3
        val l = fieldLeft + c.x * cell
        val t = fieldTop + c.y * cell
        fun dot(col: Int, row: Int) =
            canvas.drawRect(l + col * s, t + row * s, l + (col + 1) * s, t + (row + 1) * s, inkPaint)
        dot(1, 0); dot(0, 1); dot(2, 1); dot(1, 2)
    }

    private fun drawMessage(canvas: Canvas, title: String, vararg lines: String?) {
        val body = lines.filterNotNull()
        val fieldW = game.cols * cell
        val maxTextW = fieldW * 0.8f
        val titlePx = max(1f, floor(min(cell * 0.8f, maxTextW / PixelFont.width(title, 1f))))
        val linePx = max(1f, floor(min(cell * 0.45f, maxTextW / (body.maxOfOrNull { PixelFont.width(it, 1f) } ?: 1f))))

        val gap = cell
        val titleH = PixelFont.HEIGHT * titlePx
        val lineH = PixelFont.HEIGHT * linePx
        val contentH = titleH + body.size * (lineH + gap * 0.8f)
        val boxH = contentH + gap * 2
        val boxW = fieldW * 0.9f
        val cx = fieldLeft + fieldW / 2
        val top = fieldTop + (game.rows * cell - boxH) / 2

        canvas.drawRect(cx - boxW / 2, top, cx + boxW / 2, top + boxH, lcdPaint)
        canvas.drawRect(cx - boxW / 2, top, cx + boxW / 2, top + boxH, framePaint)

        var y = top + gap
        PixelFont.drawCentered(canvas, title, cx, y, titlePx, inkPaint)
        y += titleH + gap * 0.8f
        for (line in body) {
            PixelFont.drawCentered(canvas, line, cx, y, linePx, inkPaint)
            y += lineH + gap * 0.8f
        }
    }

    companion object {
        const val LCD = 0xFFA7B59A.toInt()
        const val INK = 0xFF1E2A1E.toInt()
        const val GHOST = 0xFF9AA88D.toInt()
        private const val CASE_TOP = 0xFF3A424B.toInt()
        private const val CASE_BOTTOM = 0xFF2A3036.toInt()
        private const val BEZEL_DP = 14f
        private const val CASE_RADIUS_DP = 24f
        private const val LCD_RADIUS_DP = 6f
        private const val BLINK_MS = 1200L
        private const val BLINK_STEP_MS = 150L

        /** Pixel size for the score header so [left] and [right] fit with a two-cell gap. */
        fun headerPx(cell: Float, fieldWidth: Float, left: String, right: String): Float {
            val units = PixelFont.width(left, 1f) + PixelFont.width(right, 1f)
            return max(1f, floor(min(cell / 2, (fieldWidth - 2 * cell) / units)))
        }
    }
}
