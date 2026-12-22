package bridgehold.rules

import kotlin.math.abs
import kotlin.math.sign

/**
 * The shape of the bridge.
 *
 * Positions use `depth` (distance ahead of the squad, 0 at the squad) and `u` (sideways).
 * The middle lane is `u` from -1 to 1 at every depth, although the bridge gets wider with
 * distance, so "straight ahead" always means "same `u`". The side lanes keep a constant width.
 */
object Bridge {
    const val FAR_DEPTH = 60f
    const val LANE_EDGE = 1f
    const val OUTER_EDGE = 1.87f
    val GATE_DEPTHS = floatArrayOf(14f, 26f, 44f)

    private const val NEAR_HALF_WIDTH = 2.3f
    private const val WIDENING = 0.165f

    /** Half the width of the middle lane, in world units. */
    fun halfWidth(depth: Float): Float = NEAR_HALF_WIDTH + WIDENING * depth

    fun worldX(u: Float, depth: Float): Float {
        val half = halfWidth(depth)
        return if (abs(u) <= LANE_EDGE) u * half
        else sign(u) * (half + (abs(u) - LANE_EDGE) * NEAR_HALF_WIDTH)
    }

    fun uAt(x: Float, depth: Float): Float {
        val half = halfWidth(depth)
        return if (abs(x) <= half) x / half
        else sign(x) * (LANE_EDGE + (abs(x) - half) / NEAR_HALF_WIDTH)
    }
}
