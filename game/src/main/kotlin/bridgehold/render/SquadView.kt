package bridgehold.render

import bridgehold.rules.Bridge
import bridgehold.rules.Squad
import kotlin.math.exp
import kotlin.math.min

/** Where each drawn soldier stands. They jog to their place in the formation, so the squad flows. */
class SquadView {
    val x = FloatArray(MOST)
    val z = FloatArray(MOST)
    var shown = 0
        private set

    /** Depth of the front row. */
    var front = 0f
        private set

    fun reset() {
        shown = 0
    }

    fun update(squad: Squad, seconds: Float) {
        val wanted = min(squad.count, MOST)
        val columns = squad.columns
        val rows = (wanted + columns - 1) / columns
        for (i in 0 until wanted) {
            val row = i / columns
            val inRow = min(columns, wanted - row * columns)
            val column = i % columns - (inRow - 1) / 2f
            val stagger = if (row % 2 == 1 && inRow == columns) 0.25f else 0f
            val placeX = Bridge.worldX(squad.u, 0f) + (column + stagger) * GAP
            val placeZ = (row - rows * 0.3f) * GAP * 1.45f
            if (i >= shown) {
                // New soldiers drop in at the back and run forward.
                x[i] = placeX + column * 0.6f
                z[i] = placeZ + 1.6f
            }
            // Those behind follow a little later.
            val pull = 1f - exp(-seconds * (16f - row))
            x[i] += (placeX - x[i]) * pull
            z[i] += (placeZ - z[i]) * (1f - exp(-seconds * 9f))
        }
        shown = wanted
        front = rows * 0.3f * GAP * 1.45f
    }

    companion object {
        const val MOST = 60

        /** Distance between two soldiers. Matches the columns the bullets come from. */
        val GAP = Squad.COLUMN_U * Bridge.halfWidth(0f)
    }
}
