package app.blokkies.ink

import app.blokkies.puzzle.Puzzle
import app.blokkies.ui.page.Page
import kotlin.math.hypot

/** A point of handwriting in page (world) units, with its time in milliseconds. */
data class Pt(val x: Float, val y: Float, val t: Long = 0)
typealias Stroke = List<Pt>

/** Turns strokes into letters: capital A-Z only, best guess first, no repeats. */
interface Recogniser {
    suspend fun recognise(strokes: List<Stroke>): List<Char>
}

/** The square under the centre of the ink, or -1 if that's outside the grid. */
fun inkTarget(strokes: List<Stroke>, puzzle: Puzzle): Int {
    val pts = strokes.flatten()
    if (pts.isEmpty()) return -1
    val cx = (pts.minOf { it.x } + pts.maxOf { it.x }) / 2
    val cy = (pts.minOf { it.y } + pts.maxOf { it.y }) / 2
    return Page.cellAt(puzzle, cx, cy)
}

/** A single short touch of the pen: select the square instead of writing. */
fun isTap(strokes: List<Stroke>): Boolean {
    if (strokes.size != 1) return false
    val s = strokes[0]
    var len = 0f
    for (k in 1 until s.size) len += hypot(s[k].x - s[k - 1].x, s[k].y - s[k - 1].y)
    return len < 4f
}
