package com.example.snake

import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class MenuHit(val row: MenuRow, val delta: Int)

/**
 * Where the settings screen's pieces go inside the LCD rectangle, in pixels. Everything is
 * measured in pixel-font units of size [px], chosen so the widest row fits.
 */
class MenuLayout(left: Float, top: Float, width: Float, height: Float, maxPx: Float) {
    val px = max(1f, floor(min(maxPx, min(width * 0.92f / ROW_UNITS, height * 0.92f / TALL_UNITS))))

    private val margin = (width - ROW_UNITS * px) / 2

    /** Left edge of the label text. */
    val labelX = left + margin

    /** Horizontal extent of a row's highlight bar (and its tap target). */
    val rowLeft = labelX - 2 * px
    val rowRight = left + width - margin + 2 * px

    val titlePx = 2 * px
    val titleY = top + (height - TALL_UNITS * px) / 2
    val rowHeight = 11 * px
    private val firstRow = titleY + 18 * px

    fun rowTop(i: Int) = firstRow + i * (rowHeight + 3 * px)

    /** Top of the text inside row [i]. */
    fun textY(i: Int) = rowTop(i) + 3 * px

    val rightArrowX = left + width - margin - 3 * px
    val leftArrowX = rightArrowX - (2 + VALUE_UNITS + 2 + 3) * px

    /** Taps right of here change the value; left of [valueCenter] steps down, right steps up. */
    val valueLeft = leftArrowX
    val valueCenter = (leftArrowX + 3 * px + rightArrowX) / 2

    val hintY = rowTop(MenuRow.entries.size - 1) + rowHeight + 8 * px

    fun hit(x: Float, y: Float): MenuHit? {
        if (x < rowLeft || x > rowRight) return null
        val row = MenuRow.entries.firstOrNull { y >= rowTop(it.ordinal) && y <= rowTop(it.ordinal) + rowHeight }
            ?: return null
        val delta = when {
            x < valueLeft -> 0
            x < valueCenter -> -1
            else -> 1
        }
        return MenuHit(row, delta)
    }

    companion object {
        /** Widest value ("ARROWS") in font units. */
        const val VALUE_UNITS = 25
        /** "CONTROLS"(32) + gap(3) + ◀(3) + pad(2) + value(25) + pad(2) + ▶(3). */
        const val ROW_UNITS = 70
        /** title(10) + gap(8) + 4 rows(44) + 3 gaps(9) + gap(8) + hint(5). */
        const val TALL_UNITS = 84
    }
}
