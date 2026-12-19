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

/**
 * The LCD module: draws the game or the settings screen, runs the game clock and turns
 * swipes/taps into moves or menu changes.
 */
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

    /** Called each time the snake eats. */
    var onEat: (() -> Unit)? = null

    /** Called when the game state changes or the settings screen opens/closes. */
    var onStateChange: (() -> Unit)? = null

    /** Called with the draft whenever a value changes on the settings screen. */
    var onMenuChange: ((Settings) -> Unit)? = null

    /** The settings screen, while it is open. */
    var menu: SettingsMenu? = null
        private set

    private val density = resources.displayMetrics.density
    private val swipe = SwipeTracker(threshold = 24 * density)

    private val framePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = FRAME }
    private val bevelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = BEVEL; style = Paint.Style.STROKE; strokeWidth = 1.5f * density
    }
    private val screenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = LCD }
    private val screenEdgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = SCREEN_EDGE; style = Paint.Style.STROKE; strokeWidth = 2.5f * density
    }
    private val innerShadowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val lcdPaint = Paint().apply { color = LCD }
    private val inkPaint = Paint().apply { color = INK }
    private val ghostPaint = Paint().apply { color = GHOST }
    private val borderPaint = Paint().apply { color = INK; style = Paint.Style.STROKE }
    private val rect = RectF()

    // Layout, recomputed in onSizeChanged.
    private var cell = 1f
    private var lcdLeft = 0f
    private var lcdTop = 0f
    private var lcdW = 0f
    private var lcdH = 0f
    private var fieldLeft = 0f
    private var fieldTop = 0f

    /** Where the settings screen draws; also used to hit-test taps on it. */
    var menuLayout = MenuLayout(0f, 0f, 1f, 1f, 1f)
        private set

    private var diedAt = 0L
    private var newRecord = false
    private var upX = 0f
    private var upY = 0f

    private val stepper = object : Runnable {
        override fun run() {
            if (game.state != State.RUNNING) return
            if (game.tick()) onEat?.invoke()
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

    /** Steers the snake, or moves through the settings screen while it is open. */
    fun turn(dir: Dir) {
        val m = menu
        if (m == null) {
            game.turn(dir)
            return
        }
        val before = m.draft
        m.move(dir)
        if (m.draft != before) onMenuChange?.invoke(m.draft)
        invalidate()
    }

    /** Tap / centre key: start, restart, pause or resume depending on state. */
    fun primaryAction() {
        if (menu != null) return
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

    /** Shows the settings screen for [current], pausing a running game. */
    fun openSettings(current: Settings) {
        pause()
        menu = SettingsMenu(current)
        invalidate()
        onStateChange?.invoke()
    }

    /** Hides the settings screen and returns its draft (null if it was not open). */
    fun closeSettings(): Settings? {
        val draft = menu?.draft ?: return null
        menu = null
        invalidate()
        onStateChange?.invoke()
        return draft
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
            MotionEvent.ACTION_UP -> {
                upX = e.x; upY = e.y
                if (swipe.up()) performClick()
            }
        }
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        val m = menu
        if (m == null) {
            primaryAction()
        } else {
            menuLayout.hit(upX, upY)?.let { hit ->
                m.select(hit.row)
                val before = m.draft
                m.step(hit.row, hit.delta)
                if (m.draft != before) onMenuChange?.invoke(m.draft)
                invalidate()
            }
        }
        return true
    }

    // ---- layout --------------------------------------------------------------------------

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val pad = FRAME_DP * density
        val availW = w - paddingLeft - paddingRight - 2 * pad
        val availH = h - paddingTop - paddingBottom - 2 * pad
        // LCD is (cols + 2) x (rows + 6) cells: margins, a header row for the score, the field.
        cell = max(1f, floor(min(availW / (game.cols + 2), availH / (game.rows + 6))))
        lcdW = cell * (game.cols + 2)
        lcdH = cell * (game.rows + 6)
        lcdLeft = floor(paddingLeft + (w - paddingLeft - paddingRight - lcdW) / 2)
        lcdTop = floor(paddingTop + (h - paddingTop - paddingBottom - lcdH) / 2)
        fieldLeft = lcdLeft + cell
        fieldTop = lcdTop + cell * 5
        borderPaint.strokeWidth = max(1f, floor(cell / 5))
        innerShadowPaint.shader = LinearGradient(
            0f, lcdTop, 0f, lcdTop + 12 * density, 0x38000000, 0, Shader.TileMode.CLAMP,
        )
        menuLayout = MenuLayout(lcdLeft, lcdTop, lcdW, lcdH, maxPx = cell / 2)
    }

    // ---- drawing -------------------------------------------------------------------------

    override fun onDraw(canvas: Canvas) {
        val pad = FRAME_DP * density
        val frameRadius = FRAME_RADIUS_DP * density
        val lcdRadius = LCD_RADIUS_DP * density

        // Dark frame around the screen, with a lighter bevel line and a soft shadow.
        rect.set(lcdLeft - pad, lcdTop - pad, lcdLeft + lcdW + pad, lcdTop + lcdH + pad)
        Chrome.drawShadow(canvas, rect, frameRadius, density)
        canvas.drawRoundRect(rect, frameRadius, frameRadius, framePaint)
        rect.inset(-bevelPaint.strokeWidth / 2, -bevelPaint.strokeWidth / 2)
        canvas.drawRoundRect(rect, frameRadius, frameRadius, bevelPaint)

        rect.set(lcdLeft, lcdTop, lcdLeft + lcdW, lcdTop + lcdH)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, screenPaint)

        val m = menu
        if (m != null) drawMenu(canvas, m) else drawGame(canvas)

        rect.set(lcdLeft, lcdTop, lcdLeft + lcdW, lcdTop + lcdH)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, innerShadowPaint)
        canvas.drawRoundRect(rect, lcdRadius, lcdRadius, screenEdgePaint)
    }

    private fun drawGame(canvas: Canvas) {
        drawHeader(canvas)

        val inset = cell * 0.4f
        canvas.drawRect(
            fieldLeft - inset, fieldTop - inset,
            fieldLeft + game.cols * cell + inset, fieldTop + game.rows * cell + inset,
            borderPaint,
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
    }

    private fun drawMenu(canvas: Canvas, m: SettingsMenu) {
        val l = menuLayout
        val cx = lcdLeft + lcdW / 2
        PixelFont.drawCentered(canvas, "SETTINGS", cx, l.titleY, l.titlePx, inkPaint)

        for (row in MenuRow.entries) {
            val i = row.ordinal
            val selected = row == m.selected
            val top = l.rowTop(i)
            if (selected) canvas.drawRect(l.rowLeft, top, l.rowRight, top + l.rowHeight, inkPaint)
            val fg = if (selected) lcdPaint else inkPaint
            val bg = if (selected) inkPaint else lcdPaint
            val y = l.textY(i)
            PixelFont.draw(canvas, row.label, l.labelX, y, l.px, fg)
            PixelFont.draw(canvas, "<", l.leftArrowX, y, l.px, fg)
            PixelFont.draw(canvas, ">", l.rightArrowX, y, l.px, fg)
            if (row == MenuRow.SPEED) {
                drawSpeedBar(canvas, m.draft.speed, l.valueCenter, y, l.px, fg, bg)
            } else {
                PixelFont.drawCentered(canvas, m.valueText(row), l.valueCenter, y, l.px, fg)
            }
        }
        PixelFont.drawCentered(canvas, m.hint(), cx, l.hintY, l.px, inkPaint)
    }

    /** Five 3x5 blocks: solid up to [level], hollow after. */
    private fun drawSpeedBar(canvas: Canvas, level: Int, centerX: Float, y: Float, px: Float, fg: Paint, bg: Paint) {
        val total = Settings.SPEED_LEVELS * 4 - 1
        var x = centerX - total * px / 2
        for (i in 1..Settings.SPEED_LEVELS) {
            canvas.drawRect(x, y, x + 3 * px, y + 5 * px, fg)
            if (i > level) canvas.drawRect(x + px, y + px, x + 2 * px, y + 4 * px, bg)
            x += 4 * px
        }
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
        canvas.drawRect(cx - boxW / 2, top, cx + boxW / 2, top + boxH, borderPaint)

        var y = top + gap
        PixelFont.drawCentered(canvas, title, cx, y, titlePx, inkPaint)
        y += titleH + gap * 0.8f
        for (line in body) {
            PixelFont.drawCentered(canvas, line, cx, y, linePx, inkPaint)
            y += lineH + gap * 0.8f
        }
    }

    companion object {
        const val LCD = 0xFFC3DA72.toInt()
        const val INK = 0xFF1C2512.toInt()
        const val GHOST = 0xFFB6CD66.toInt()
        private const val FRAME = 0xFF141F45.toInt()
        private const val BEVEL = 0xFF4767BA.toInt()
        private const val SCREEN_EDGE = 0xFF0B1230.toInt()
        private const val FRAME_DP = 12f
        private const val FRAME_RADIUS_DP = 22f
        private const val LCD_RADIUS_DP = 10f
        private const val BLINK_MS = 1200L
        private const val BLINK_STEP_MS = 150L

        /** Pixel size for the score header so [left] and [right] fit with a two-cell gap. */
        fun headerPx(cell: Float, fieldWidth: Float, left: String, right: String): Float {
            val units = PixelFont.width(left, 1f) + PixelFont.width(right, 1f)
            return max(1f, floor(min(cell / 2, (fieldWidth - 2 * cell) / units)))
        }
    }
}
