package app.blokkies.ui.page

import app.blokkies.puzzle.Puzzle
import kotlin.math.floor

/** The puzzle page in world units: an A4 sheet 660 x 933 with 40-unit squares. */
object Page {
    const val S = 40f
    const val GX = 30f
    const val GY = 63f
    const val W = 660f
    const val H = 933f

    /** Square under the world point (x, y), or -1 outside the grid. */
    fun cellAt(p: Puzzle, x: Float, y: Float): Int {
        val c = floor((x - GX) / S).toInt()
        val r = floor((y - GY) / S).toInt()
        return if (r < 0 || c < 0 || r >= p.rows || c >= p.cols) -1 else r * p.cols + c
    }

    fun cellLeft(p: Puzzle, cell: Int) = GX + (cell % p.cols) * S
    fun cellTop(p: Puzzle, cell: Int) = GY + (cell / p.cols) * S
}
