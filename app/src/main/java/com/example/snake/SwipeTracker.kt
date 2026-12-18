package com.example.snake

import kotlin.math.abs
import kotlin.math.max

/**
 * Turns finger movement into directions. Each time the finger travels [threshold] from the
 * anchor it reports a direction (dominant axis) and re-anchors, so one drag can chain turns.
 */
class SwipeTracker(val threshold: Float) {
    private var anchorX = 0f
    private var anchorY = 0f
    private var swiped = false

    fun down(x: Float, y: Float) {
        anchorX = x; anchorY = y; swiped = false
    }

    fun move(x: Float, y: Float): Dir? {
        val dx = x - anchorX
        val dy = y - anchorY
        if (max(abs(dx), abs(dy)) < threshold) return null
        anchorX = x; anchorY = y; swiped = true
        return if (abs(dx) > abs(dy)) {
            if (dx > 0) Dir.RIGHT else Dir.LEFT
        } else {
            if (dy > 0) Dir.DOWN else Dir.UP
        }
    }

    /** Returns true if the gesture that just ended was a tap (no turn was reported). */
    fun up(): Boolean = !swiped
}
