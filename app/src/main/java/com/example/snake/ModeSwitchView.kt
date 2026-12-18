package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.util.AttributeSet
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import kotlin.math.min

/** Two-segment `D-PAD | TOUCH` switch for the control mode. */
class ModeSwitchView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** Current mode. Setting it only redraws; user picks go through [select]. */
    var mode = ControlMode.DPAD
        set(value) {
            field = value
            contentDescription = "Controls: ${if (value == ControlMode.DPAD) "D-pad" else "touch pad"}"
            invalidate()
        }

    var onChange: ((ControlMode) -> Unit)? = null

    private val density = resources.displayMetrics.density
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = TRACK }
    private val thumbPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = THUMB }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 13f, resources.displayMetrics)
    }
    private val rect = RectF()
    private val pill = RectF()

    init {
        mode = ControlMode.DPAD
    }

    fun select(newMode: ControlMode) {
        if (newMode == mode) return
        mode = newMode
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
        val w = min(width - 32 * density, 240 * density)
        val h = min(height.toFloat(), 36 * density)
        pill.set((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2)
        val r = h / 2
        canvas.drawRoundRect(pill, r, r, trackPaint)

        val inset = 3 * density
        val half = pill.width() / 2
        val left = if (mode == ControlMode.DPAD) pill.left else pill.left + half
        rect.set(left + inset, pill.top + inset, left + half - inset, pill.bottom - inset)
        canvas.drawRoundRect(rect, r - inset, r - inset, thumbPaint)

        val baseline = pill.centerY() - (textPaint.descent() + textPaint.ascent()) / 2
        label(canvas, "D-PAD", pill.left + half / 2, baseline, mode == ControlMode.DPAD)
        label(canvas, "TOUCH", pill.left + half * 1.5f, baseline, mode == ControlMode.TOUCH)
    }

    private fun label(canvas: Canvas, text: String, x: Float, y: Float, selected: Boolean) {
        textPaint.color = if (selected) GameView.INK else TEXT
        canvas.drawText(text, x, y, textPaint)
    }

    companion object {
        const val TRACK = 0xFF33393F.toInt()
        const val THUMB = 0xFFA7B59B.toInt()
        const val TEXT = 0xFF8A949E.toInt()
    }
}
