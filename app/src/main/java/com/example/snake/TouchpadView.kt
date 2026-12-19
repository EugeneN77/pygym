package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View

/** Blank pad that steers by thumb movement: slide to turn, tap to start/pause. */
class TouchpadView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    var onTurn: ((Dir) -> Unit)? = null
    var onTap: (() -> Unit)? = null

    private val density = resources.displayMetrics.density
    private val tracker = SwipeTracker(threshold = 16 * density)
    private val trail = ThumbTrail(maxAgeMs = 260)

    private val padPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PAD }
    private val shadePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.WELL_RIM; style = Paint.Style.STROKE; strokeWidth = 2 * density
    }
    private val glowRadius = 44 * density
    private val glowShader = RadialGradient(
        0f, 0f, glowRadius, intArrayOf(0x77C3DA72, 0x26C3DA72, 0x00C3DA72), floatArrayOf(0f, 0.45f, 1f),
        Shader.TileMode.CLAMP,
    )
    private val glowMatrix = Matrix()
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = glowShader }
    private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xF0E4F2B0.toInt() }
    private val trailPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = GameView.LCD }
    private val iconPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.LABEL; style = Paint.Style.STROKE
        strokeWidth = 2 * density; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }
    private val hintPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.LABEL
        textAlign = Paint.Align.CENTER
        typeface = Chrome.font
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 14f, resources.displayMetrics)
    }
    private val rect = RectF()

    private var activePointer = NO_POINTER
    private var lastDir: Dir? = null
    private var dotX = 0f
    private var dotY = 0f

    init {
        contentDescription = "Touch pad: slide to steer, tap to pause"
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        val now = SystemClock.uptimeMillis()
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                activePointer = e.getPointerId(0)
                lastDir = null
                tracker.down(e.x, e.y)
                dotX = e.x; dotY = e.y
                trail.add(dotX, dotY, now)
            }
            MotionEvent.ACTION_MOVE -> {
                val i = e.findPointerIndex(activePointer)
                if (i >= 0) {
                    dotX = e.getX(i); dotY = e.getY(i)
                    trail.add(dotX, dotY, now)
                    tracker.move(dotX, dotY)?.let { dir ->
                        if (dir != lastDir) performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                        lastDir = dir
                        onTurn?.invoke(dir)
                    }
                }
            }
            MotionEvent.ACTION_POINTER_UP -> {
                // The tracking finger left while another stays down: stop tracking, no tap.
                if (e.getPointerId(e.actionIndex) == activePointer) activePointer = NO_POINTER
            }
            MotionEvent.ACTION_UP -> {
                val tracking = activePointer != NO_POINTER
                activePointer = NO_POINTER
                if (tracking && tracker.up()) performClick()
            }
            MotionEvent.ACTION_CANCEL -> activePointer = NO_POINTER
        }
        invalidate()
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        onTap?.invoke()
        return true
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val top = paddingTop + 20 * density
        shadePaint.shader = LinearGradient(0f, top, 0f, top + 28 * density, 0x55000000, 0, Shader.TileMode.CLAMP)
    }

    override fun onDraw(canvas: Canvas) {
        val m = 20 * density
        val r = 32 * density
        rect.set(paddingLeft + m, paddingTop + m, width - paddingRight - m, height - paddingBottom - m)
        // Recessed panel: rim, flat floor, shading from the top edge.
        canvas.drawRoundRect(rect, r, r, edgePaint)
        canvas.drawRoundRect(rect, r, r, padPaint)
        canvas.drawRoundRect(rect, r, r, shadePaint)
        val cx = rect.centerX()
        val cy = rect.centerY()

        val now = SystemClock.uptimeMillis()
        for (p in trail.points(now)) {
            val fade = 1f - p.age
            trailPaint.alpha = (90 * fade).toInt()
            canvas.drawCircle(p.x, p.y, 10 * density * fade, trailPaint)
        }

        if (activePointer != NO_POINTER) {
            glowMatrix.setTranslate(dotX, dotY)
            glowShader.setLocalMatrix(glowMatrix)
            canvas.drawCircle(dotX, dotY, glowRadius, glowPaint)
            canvas.drawCircle(dotX, dotY, 7 * density, corePaint)
        } else {
            drawHint(canvas, cx, cy)
        }

        if (!trail.isEmpty(now)) postInvalidateOnAnimation()
    }

    /** A small ring with four chevrons (echoing the D-pad) above two hint lines. */
    private fun drawHint(canvas: Canvas, cx: Float, cy: Float) {
        val iy = cy - 26 * density
        val ring = 9 * density
        canvas.drawCircle(cx, iy, ring, iconPaint)
        val d = ring + 9 * density
        val s = 4 * density
        for (dir in Dir.entries) {
            val px = cx + dir.dx * d
            val py = iy + dir.dy * d
            canvas.drawLine(px - dir.dx * s / 2 - dir.dy * s, py - dir.dy * s / 2 - dir.dx * s, px + dir.dx * s / 2, py + dir.dy * s / 2, iconPaint)
            canvas.drawLine(px - dir.dx * s / 2 + dir.dy * s, py - dir.dy * s / 2 + dir.dx * s, px + dir.dx * s / 2, py + dir.dy * s / 2, iconPaint)
        }
        val line = hintPaint.textSize * 1.4f
        canvas.drawText("Slide to steer", cx, cy + 22 * density, hintPaint)
        canvas.drawText("Tap to pause", cx, cy + 22 * density + line, hintPaint)
    }

    companion object {
        const val PAD = 0xFF1C2C62.toInt()
        private const val NO_POINTER = -1
    }
}
