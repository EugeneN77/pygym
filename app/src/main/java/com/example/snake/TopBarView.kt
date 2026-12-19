package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.util.AttributeSet
import android.util.TypedValue
import android.view.View

/** Decorative top strip of the handheld: power light on the left, speaker grille on the right. */
class TopBarView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private val density = resources.displayMetrics.density
    private val ledPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.LED }
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.LED; alpha = 0x40 }
    private val ledRimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.GRILLE; style = Paint.Style.STROKE; strokeWidth = 1.5f * density
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.LABEL
        typeface = Chrome.bold
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 10f, resources.displayMetrics)
        letterSpacing = 0.2f
    }
    private val grillePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.GRILLE; strokeWidth = 2.5f * density; strokeCap = Paint.Cap.ROUND
    }

    init {
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    override fun onDraw(canvas: Canvas) {
        val cy = height / 2f
        val inset = 28 * density
        canvas.drawCircle(inset, cy, 8 * density, glowPaint)
        canvas.drawCircle(inset, cy, 4.5f * density, ledPaint)
        canvas.drawCircle(inset, cy, 5.5f * density, ledRimPaint)
        val baseline = cy - (textPaint.descent() + textPaint.ascent()) / 2
        canvas.drawText("POWER", inset + 14 * density, baseline, textPaint)

        val h = 6 * density
        var x = width - inset
        repeat(7) {
            canvas.drawLine(x - 2 * density, cy + h, x + 2 * density, cy - h, grillePaint)
            x -= 5.5f * density
        }
    }
}
