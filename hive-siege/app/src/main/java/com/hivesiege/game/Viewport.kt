package com.hivesiege.game

import com.hivesiege.game.engine.Config
import kotlin.math.max
import kotlin.math.min

/**
 * Maps the logical playfield onto the screen. The field fills the width (or height on wide
 * screens); on tall phones it sits high so the space below is a thumb zone for dragging.
 */
class Viewport(val widthPx: Int, val heightPx: Int) {
    val scale: Float
    val offsetX: Float
    val offsetY: Float

    init {
        val w = max(1, widthPx).toFloat()
        val h = max(1, heightPx).toFloat()
        scale = min(w / Config.W, h / Config.H)
        offsetX = (w - Config.W * scale) / 2f
        val spare = h - Config.H * scale
        offsetY = spare * TOP_SHARE
    }

    fun toLogicalDx(dxPx: Float): Float = dxPx / scale

    /** Bottom of the playfield in pixels. */
    val fieldBottom: Float get() = offsetY + Config.H * scale

    companion object {
        /** Fraction of spare vertical space placed above the field; the rest is thumb zone. */
        const val TOP_SHARE = 0.3f
    }
}
