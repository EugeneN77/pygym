package com.example.snake

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import kotlin.math.min

/** Segmented `D-pad | Touch` switch with a sliding thumb. */
class ModeSwitchView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** Current mode. Setting it jumps the thumb; user picks go through [select], which animates. */
    var mode = ControlMode.DPAD
        set(value) {
            field = value
            animator?.cancel()
            thumbPosition = target(value)
            describe()
            invalidate()
        }

    var onChange: ((ControlMode) -> Unit)? = null

    /** Thumb position: 0 = D-pad, 1 = Touch. Animates between the two. */
    var thumbPosition = 0f
        private set

    private var animator: ValueAnimator? = null

    private val density = resources.displayMetrics.density
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = TRACK }
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.HIGHLIGHT; style = Paint.Style.STROKE; strokeWidth = density
    }
    private val thumbPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = GameView.LCD }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Chrome.font
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 14f, resources.displayMetrics)
    }
    private val rect = RectF()
    private val pill = RectF()

    init {
        describe()
    }

    fun select(newMode: ControlMode) {
        if (newMode == mode) return
        val from = thumbPosition
        mode = newMode
        thumbPosition = from
        animator = ValueAnimator.ofFloat(from, target(newMode)).apply {
            duration = SLIDE_MS
            interpolator = DecelerateInterpolator(1.6f)
            addUpdateListener {
                thumbPosition = it.animatedValue as Float
                invalidate()
            }
            start()
        }
        onChange?.invoke(newMode)
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (e.actionMasked == MotionEvent.ACTION_UP) {
            if (pill.contains(e.x, e.y)) {
                select(if (e.x < pill.centerX()) ControlMode.DPAD else ControlMode.TOUCH)
            }
            performClick()
        }
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDraw(canvas: Canvas) {
        val w = min(width - 32 * density, 232 * density)
        val h = min(height.toFloat(), 40 * density)
        pill.set((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2)
        val r = h / 2
        canvas.drawRoundRect(pill, r, r, trackPaint)
        rect.set(pill)
        rect.inset(density / 2, density / 2)
        canvas.drawRoundRect(rect, r, r, edgePaint)

        val inset = 4 * density
        val half = pill.width() / 2
        val left = pill.left + half * thumbPosition
        rect.set(left + inset, pill.top + inset, left + half - inset, pill.bottom - inset)
        Chrome.drawShadow(canvas, rect, r - inset, density * 0.4f)
        canvas.drawRoundRect(rect, r - inset, r - inset, thumbPaint)

        val baseline = pill.centerY() - (textPaint.descent() + textPaint.ascent()) / 2
        label(canvas, "D-pad", pill.left + half / 2, baseline, 1f - thumbPosition)
        label(canvas, "Touch", pill.left + half * 1.5f, baseline, thumbPosition)
    }

    /** [on] = 1 when the thumb sits under this label. */
    private fun label(canvas: Canvas, text: String, x: Float, y: Float, on: Float) {
        textPaint.color = blend(Chrome.ON_SURFACE_DIM, GameView.INK, on)
        canvas.drawText(text, x, y, textPaint)
    }

    private fun describe() {
        contentDescription = "Controls: ${if (mode == ControlMode.DPAD) "D-pad" else "touch pad"}"
    }

    private fun target(m: ControlMode) = if (m == ControlMode.TOUCH) 1f else 0f

    companion object {
        const val TRACK = 0xFF1B1F23.toInt()
        private const val SLIDE_MS = 220L

        private fun blend(a: Int, b: Int, t: Float): Int {
            fun ch(x: Int, y: Int) = (x + (y - x) * t).toInt()
            return Color.rgb(
                ch(Color.red(a), Color.red(b)), ch(Color.green(a), Color.green(b)), ch(Color.blue(a), Color.blue(b)),
            )
        }
    }
}
