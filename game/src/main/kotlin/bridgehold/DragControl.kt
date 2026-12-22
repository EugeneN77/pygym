package bridgehold

import bridgehold.rules.Bridge
import bridgehold.rules.Squad

/** Follows one finger. The squad moves as far as the finger does, wherever the finger starts. */
class DragControl {
    /** World units the squad moves for each pixel. */
    var reach = 0f
    private var finger = NONE
    private var fromX = 0f
    private var fromWorld = 0f

    fun down(pointer: Int, x: Float, u: Float) {
        if (finger != NONE) return
        finger = pointer
        fromX = x
        fromWorld = Bridge.worldX(u, 0f)
    }

    /** Where the squad should go, or null if this finger isn't steering. */
    fun moved(pointer: Int, x: Float): Float? {
        if (pointer != finger) return null
        val wanted = fromWorld + (x - fromX) * reach
        val world = wanted.coerceIn(-EDGE, EDGE)
        if (world != wanted) {
            // Past the edge: start again from here, so turning back works at once.
            fromX = x
            fromWorld = world
        }
        return Bridge.uAt(world, 0f)
    }

    fun up(pointer: Int) {
        if (pointer == finger) release()
    }

    fun release() {
        finger = NONE
    }

    private companion object {
        const val NONE = -1
        val EDGE = Bridge.worldX(Squad.MAX_U, 0f)
    }
}
