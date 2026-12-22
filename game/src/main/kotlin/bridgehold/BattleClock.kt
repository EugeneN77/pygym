package bridgehold

import bridgehold.rules.Battle
import kotlin.math.abs

/** Turns uneven frame times into the battle's fixed steps. */
class BattleClock {
    private var owed = 0.0

    /** Seconds the picture is past the latest step. */
    val ahead: Float get() = owed.toFloat()

    /** How many steps to run for a frame. After a long pause, the missed time is dropped. */
    fun advance(frameSeconds: Float): Int {
        // Screens report slightly uneven times. Near 60 a second, count exactly one step for each frame.
        owed += if (abs(frameSeconds - STEP) < JITTER) STEP else frameSeconds.toDouble()
        // The tiny extra keeps rounding from skipping a step at exactly 60 frames a second.
        val steps = ((owed + 1e-5) / STEP).toInt()
        if (steps > MOST_STEPS) {
            owed = 0.0
            return MOST_STEPS
        }
        owed = maxOf(0.0, owed - steps * STEP)
        return steps
    }

    private companion object {
        const val STEP = Battle.STEP.toDouble()
        const val MOST_STEPS = 4
        const val JITTER = 0.0025
    }
}
