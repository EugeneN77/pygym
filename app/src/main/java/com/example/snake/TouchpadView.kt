package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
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

    private val padPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PAD }
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = EDGE; style = Paint.Style.STROKE; strokeWidth = 2 * density
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = DOT }
    private val hintPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = HINT
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 13f, resources.displayMetrics)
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
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                activePointer = e.getPointerId(0)
                lastDir = null
                tracker.down(e.x, e.y)
                dotX = e.x; dotY = e.y
            }
            MotionEvent.ACTION_MOVE -> {
                val i = e.findPointerIndex(activePointer)
                if (i >= 0) {
                    dotX = e.getX(i); dotY = e.getY(i)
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

    override fun onDraw(canvas: Canvas) {
        val m = 16 * density
        val r = 28 * density
        rect.set(paddingLeft + m, paddingTop + m, width - paddingRight - m, height - paddingBottom - m)
        canvas.drawRoundRect(rect, r, r, padPaint)
        canvas.drawRoundRect(rect, r, r, edgePaint)

        if (activePointer != NO_POINTER) {
            canvas.drawCircle(dotX, dotY, 26 * density, dotPaint)
        } else {
            val cy = rect.centerY()
            canvas.drawText("SLIDE TO STEER", rect.centerX(), cy - hintPaint.textSize * 0.2f, hintPaint)
            canvas.drawText("TAP TO PAUSE", rect.centerX(), cy + hintPaint.textSize * 1.3f, hintPaint)
        }
    }

    companion object {
        const val PAD = 0xFF2E3338.toInt()
        const val EDGE = 0xFF3D444C.toInt()
        const val DOT = 0x40C9D3BF
        const val HINT = 0xFF5F6872.toInt()
        private const val NO_POINTER = -1
    }
}
