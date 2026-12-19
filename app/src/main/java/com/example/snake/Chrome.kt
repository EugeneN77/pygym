package com.example.snake

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface

/** Shared look for the handheld body around the LCD. */
object Chrome {
    const val BODY_TOP = 0xFF2F4E98.toInt()
    const val BODY_BOTTOM = 0xFF203878.toInt()
    const val LABEL = 0xFF9DB0DA.toInt()
    const val ICON = 0xFFF2F5FB.toInt()
    const val HIGHLIGHT = 0x26FFFFFF

    const val BUTTON = 0xFF263D7E.toInt()
    const val BUTTON_RIM = 0xFF4A68B8.toInt()
    const val BUTTON_SIDE = 0xFF162857.toInt()

    const val WELL = 0xFF1A2A5E.toInt()
    const val WELL_RIM = 0xFF3D5AA8.toInt()
    const val CROSS = 0xFF2C4584.toInt()
    const val CROSS_SIDE = 0xFF15244F.toInt()

    const val YELLOW_TOP = 0xFFFFD54A.toInt()
    const val YELLOW_BOTTOM = 0xFFF2AE1F.toInt()
    const val YELLOW_SIDE = 0xFFB07A10.toInt()
    const val YELLOW_TEXT = 0xFF2B2108.toInt()

    const val LED = 0xFF61E58F.toInt()
    const val GRILLE = 0xFF16244F.toInt()

    val font: Typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    val bold: Typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)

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
