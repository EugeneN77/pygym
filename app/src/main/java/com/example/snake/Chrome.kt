package com.example.snake

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface

/** Shared look for everything around the LCD. */
object Chrome {
    const val BG_TOP = 0xFF23282E.toInt()
    const val BG_BOTTOM = 0xFF121417.toInt()
    const val SURFACE = 0xFF2E343B.toInt()
    const val SURFACE_HI = 0xFF3B434C.toInt()
    const val HIGHLIGHT = 0x14FFFFFF
    const val ON_SURFACE = 0xFFC9D3BF.toInt()
    const val ON_SURFACE_DIM = 0xFF7D8792.toInt()

    val font: Typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)

    private val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tmp = RectF()

    /**
     * Soft drop shadow faked with stacked translucent shapes, so it looks the same on every
     * API level and with hardware acceleration.
     */
    fun drawShadow(canvas: Canvas, r: RectF, radius: Float, density: Float, oval: Boolean = false) {
        val steps = 7
        for (i in steps downTo 1) {
            val grow = i * 1.6f * density
            tmp.set(r.left - grow, r.top - grow + 3 * density, r.right + grow, r.bottom + grow + 3 * density)
            shadowPaint.color = ((10 - i) * 3 shl 24) // alpha 27..9, black
            if (oval) canvas.drawOval(tmp, shadowPaint)
            else canvas.drawRoundRect(tmp, radius + grow, radius + grow, shadowPaint)
        }
    }
}
