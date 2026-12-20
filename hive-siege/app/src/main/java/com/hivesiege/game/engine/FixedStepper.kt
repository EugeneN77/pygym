package com.hivesiege.game.engine

import kotlin.math.min

/** Runs a fixed-rate tick from variable frame times, dropping backlog after long gaps. */
class FixedStepper(
    private val step: Float = 1f / 60f,
    private val maxFrame: Float = 0.1f,
    private val maxSteps: Int = 6,
) {
    private var acc = 0f

    fun advance(frameDt: Float, tick: (Float) -> Unit): Int {
        acc += min(frameDt, maxFrame).coerceAtLeast(0f)
        var n = 0
        // Small epsilon so float rounding does not skip a tick at exactly one step.
        while (acc >= step - 1e-6f && n < maxSteps) {
            tick(step)
            acc -= step
            n++
        }
        if (n == maxSteps) acc = 0f
        return n
    }
}
