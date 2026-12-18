package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min

/** Phone-style navigation pad: four arrows around a centre action key. */
class KeypadView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** Arrow pressed, or null for the centre key. */
    var onKey: ((Dir?) -> Unit)? = null

    private val keyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = KEY }
    private val keyDownPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = KEY_DOWN }
    private val markPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = MARK }
    private val rect = RectF()
    private val arrow = Path()

    private var cx = 0f
    private var cy = 0f
    private var keySize = 0f

    /** Index of the highlighted key: Dir.ordinal, CENTRE, or NONE. */
    private var pressed = NONE

    init {
        contentDescription = "Direction keys"
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val side = min(w - paddingLeft - paddingRight, h - paddingTop - paddingBottom) * 0.92f
        keySize = side / 3
        cx = paddingLeft + (w - paddingLeft - paddingRight) / 2f
        cy = paddingTop + (h - paddingTop - paddingBottom) / 2f
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = e.actionIndex
                val dir = keyAt(e.getX(i) - cx, e.getY(i) - cy, keySize / 2)
                pressed = dir?.ordinal ?: CENTRE
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onKey?.invoke(dir)
                invalidate()
            }
            MotionEvent.ACTION_UP -> {
                pressed = NONE
                performClick()
                invalidate()
            }
            MotionEvent.ACTION_CANCEL -> {
                pressed = NONE
                invalidate()
            }
        }
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDraw(canvas: Canvas) {
        drawKey(canvas, 0f, -1f, Dir.UP.ordinal)
        drawKey(canvas, 0f, 1f, Dir.DOWN.ordinal)
        drawKey(canvas, -1f, 0f, Dir.LEFT.ordinal)
        drawKey(canvas, 1f, 0f, Dir.RIGHT.ordinal)
        drawKey(canvas, 0f, 0f, CENTRE)
    }

    private fun drawKey(canvas: Canvas, gx: Float, gy: Float, id: Int) {
        val m = keySize * 0.06f
        val kx = cx + gx * keySize
        val ky = cy + gy * keySize
        val half = keySize / 2 - m
        rect.set(kx - half, ky - half, kx + half, ky + half)
        val r = if (id == CENTRE) half else keySize * 0.22f
        canvas.drawRoundRect(rect, r, r, if (pressed == id) keyDownPaint else keyPaint)

        if (id == CENTRE) {
            canvas.drawCircle(kx, ky, keySize * 0.1f, markPaint)
            return
        }
        // Triangle pointing away from the centre.
        val a = keySize * 0.16f
        arrow.reset()
        arrow.moveTo(kx + gx * a, ky + gy * a)
        arrow.lineTo(kx - gx * a * 0.6f + gy * a, ky - gy * a * 0.6f + gx * a)
        arrow.lineTo(kx - gx * a * 0.6f - gy * a, ky - gy * a * 0.6f - gx * a)
        arrow.close()
        canvas.drawPath(arrow, markPaint)
    }

    companion object {
        const val KEY = 0xFF4A525B.toInt()
        const val KEY_DOWN = 0xFF6E7883.toInt()
        const val MARK = 0xFFC9D3BF.toInt()
        private const val NONE = -1
        private const val CENTRE = 4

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
