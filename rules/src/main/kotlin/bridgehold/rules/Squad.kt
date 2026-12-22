package bridgehold.rules

import kotlin.math.ceil
import kotlin.math.min
import kotlin.math.sqrt

/** The player's soldiers, standing in columns side by side. */
class Squad(count: Int) {
    var count = count
        internal set
    var u = 0f
        internal set

    val columns: Int get() = min(MAX_COLUMNS, ceil(sqrt(count.toFloat())).toInt()).coerceAtLeast(1)

    /** Half the squad's width. */
    val halfU: Float get() = columns * COLUMN_U / 2f

    fun columnU(column: Int): Float = u + (column - (columns - 1) / 2f) * COLUMN_U

    internal fun slideTo(target: Float) {
        val limited = target.coerceIn(-MAX_U, MAX_U)
        u += (limited - u).coerceIn(-SLIDE_PER_STEP, SLIDE_PER_STEP)
    }

    companion object {
        const val MAX_COLUMNS = 8

        /** Distance between two columns. */
        const val COLUMN_U = 0.148f
        const val MAX_U = 1.6f
        private val SLIDE_PER_STEP = 9f / Bridge.halfWidth(0f) * Battle.STEP
    }
}
