package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.CornerPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.SystemClock
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min

enum class CentreIcon { PLAY, PAUSE }

/** Round navigation ring: four chevrons around a centre play/pause button. */
class KeypadView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** Arrow pressed, or null for the centre key. */
    var onKey: ((Dir?) -> Unit)? = null

    /** Supplies the game state so the centre key can show play or pause. */
    var stateOf: () -> State = { State.READY }

    val shownIcon: CentreIcon get() = centreIcon(stateOf())

    private val density = resources.displayMetrics.density

    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = KEY }
    private val buttonPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.SURFACE_HI }
    private val pressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PRESS }
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.HIGHLIGHT; style = Paint.Style.STROKE; strokeWidth = density
    }
    private val dividerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = DIVIDER; strokeWidth = 1.5f * density; strokeCap = Paint.Cap.ROUND
    }
    private val chevronPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.ON_SURFACE; style = Paint.Style.STROKE
        strokeWidth = 3.5f * density; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }
    private val iconPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.ON_SURFACE; pathEffect = CornerPathEffect(2 * density)
    }
    private val rect = RectF()
    private val path = Path()

    private var cx = 0f
    private var cy = 0f
    private var outer = 0f
    private var inner = 0f

    /** Highlighted key: Dir.ordinal, CENTRE, or NONE. Fades out after release. */
    private var pressed = NONE
    private var held = false
    private var releasedAt = 0L

    init {
        contentDescription = "Direction keys"
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        outer = min(w - paddingLeft - paddingRight, h - paddingTop - paddingBottom) * 0.44f
        inner = outer * 0.36f
        cx = paddingLeft + (w - paddingLeft - paddingRight) / 2f
        cy = paddingTop + (h - paddingTop - paddingBottom) / 2f
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = e.actionIndex
                val dir = keyAt(e.getX(i) - cx, e.getY(i) - cy, inner)
                pressed = dir?.ordinal ?: CENTRE
                held = true
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onKey?.invoke(dir)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                held = false
                releasedAt = SystemClock.uptimeMillis()
                if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
            }
        }
        invalidate()
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDraw(canvas: Canvas) {
        val pressAlpha = if (held) 1f else 1f - (SystemClock.uptimeMillis() - releasedAt) / FADE_MS.toFloat()

        // Ring.
        rect.set(cx - outer, cy - outer, cx + outer, cy + outer)
        Chrome.drawShadow(canvas, rect, outer, density, oval = true)
        canvas.drawOval(rect, ringPaint)
        rect.inset(density / 2, density / 2)
        canvas.drawOval(rect, edgePaint)

        // Pressed segment.
        if (pressed in 0..3 && pressAlpha > 0f) {
            pressPaint.alpha = (255 * pressAlpha).toInt()
            canvas.drawPath(segment(Dir.entries[pressed]), pressPaint)
        }

        // Diagonal dividers hint at the four segments.
        val d0 = (inner + 6 * density) * DIAG
        val d1 = (outer - 10 * density) * DIAG
        for ((sx, sy) in listOf(1f to 1f, -1f to 1f, 1f to -1f, -1f to -1f)) {
            canvas.drawLine(cx + sx * d0, cy + sy * d0, cx + sx * d1, cy + sy * d1, dividerPaint)
        }

        for (dir in Dir.entries) drawChevron(canvas, dir)

        // Centre button, slightly sunk while pressed.
        val centrePressed = pressed == CENTRE && pressAlpha > 0f
        val r = inner * (if (centrePressed) 0.94f else 1f)
        rect.set(cx - r, cy - r, cx + r, cy + r)
        Chrome.drawShadow(canvas, rect, r, density, oval = true)
        canvas.drawOval(rect, buttonPaint)
        rect.inset(density / 2, density / 2)
        canvas.drawOval(rect, edgePaint)
        drawIcon(canvas, shownIcon, r * 0.34f)

        if (!held && pressAlpha > 0f) postInvalidateOnAnimation()
    }

    private fun segment(dir: Dir): Path {
        val mid = when (dir) {
            Dir.RIGHT -> 0f; Dir.DOWN -> 90f; Dir.LEFT -> 180f; Dir.UP -> 270f
        }
        val gap = 4 * density
        path.reset()
        rect.set(cx - outer + gap, cy - outer + gap, cx + outer - gap, cy + outer - gap)
        path.arcTo(rect, mid - 44f, 88f, true)
        val ir = inner + gap
        rect.set(cx - ir, cy - ir, cx + ir, cy + ir)
        path.arcTo(rect, mid + 44f, -88f)
        path.close()
        return path
    }

    private fun drawChevron(canvas: Canvas, dir: Dir) {
        val dist = (outer + inner) / 2 + 2 * density
        val px = cx + dir.dx * dist
        val py = cy + dir.dy * dist
        val s = outer * 0.09f
        // Tip points away from the centre; arms spread along the perpendicular.
        path.reset()
        path.moveTo(px - dir.dx * s * 0.5f - dir.dy * s, py - dir.dy * s * 0.5f - dir.dx * s)
        path.lineTo(px + dir.dx * s * 0.5f, py + dir.dy * s * 0.5f)
        path.lineTo(px - dir.dx * s * 0.5f + dir.dy * s, py - dir.dy * s * 0.5f + dir.dx * s)
        canvas.drawPath(path, chevronPaint)
    }

    private fun drawIcon(canvas: Canvas, icon: CentreIcon, size: Float) {
        path.reset()
        when (icon) {
            CentreIcon.PLAY -> {
                // Optical centring: nudge the triangle right a little.
                val ox = cx + size * 0.15f
                path.moveTo(ox - size * 0.8f, cy - size)
                path.lineTo(ox + size, cy)
                path.lineTo(ox - size * 0.8f, cy + size)
                path.close()
                canvas.drawPath(path, iconPaint)
            }
            CentreIcon.PAUSE -> {
                val bw = size * 0.55f
                val gap = size * 0.35f
                val rr = bw / 3
                rect.set(cx - gap - bw, cy - size, cx - gap, cy + size)
                canvas.drawRoundRect(rect, rr, rr, iconPaint)
                rect.set(cx + gap, cy - size, cx + gap + bw, cy + size)
                canvas.drawRoundRect(rect, rr, rr, iconPaint)
            }
        }
    }

    companion object {
        const val KEY = Chrome.SURFACE
        private const val PRESS = 0xFF46505A.toInt()
        private const val DIVIDER = 0xFF252A30.toInt()
        private const val NONE = -1
        private const val CENTRE = 4
        private const val FADE_MS = 180L
        private const val DIAG = 0.7071f

        fun centreIcon(state: State): CentreIcon =
            if (state == State.RUNNING) CentreIcon.PAUSE else CentreIcon.PLAY

        /**
         * Which key a touch at offset ([dx], [dy]) from the pad's centre hits.
         * Inside [centerRadius] is the centre key (null); elsewhere the dominant axis wins,
         * so the whole view is a hit target.
         */
        fun keyAt(dx: Float, dy: Float, centerRadius: Float): Dir? = when {
            hypot(dx, dy) < centerRadius -> null
            abs(dx) > abs(dy) -> if (dx > 0) Dir.RIGHT else Dir.LEFT
            else -> if (dy > 0) Dir.DOWN else Dir.UP
        }
    }
}
