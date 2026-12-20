package app.blokkies.ink

import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.TestWords
import app.blokkies.ui.page.Page
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class InkTargetTest {
    private val p = PuzzleFactory.make(PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.MEDIUM, number = 3), TestWords.of("en"))
    private fun x(col: Double) = (Page.GX + col * Page.S).toFloat()
    private fun y(row: Double) = (Page.GY + row * Page.S).toFloat()

    @Test
    fun letterAcrossBorderGoesToCentre() {
        // Starts inside column 3, ends inside column 4; the ink's centre is in column 4.
        val stroke = listOf(Pt(x(3.6), y(5.2)), Pt(x(4.9), y(5.8)))
        assertEquals(5 * p.cols + 4, inkTarget(listOf(stroke), p))
    }

    @Test
    fun outsideGridIsMinusOne() {
        assertEquals(-1, inkTarget(listOf(listOf(Pt(5f, 5f), Pt(20f, 20f))), p))
        assertEquals(-1, inkTarget(listOf(listOf(Pt(x(15.5), y(2.0)), Pt(x(15.9), y(2.5)))), p))
    }

    @Test
    fun tapDetection() {
        assertTrue(isTap(listOf(listOf(Pt(100f, 100f)))))
        assertTrue(isTap(listOf(listOf(Pt(100f, 100f), Pt(101f, 101f)))))
        assertFalse(isTap(listOf(listOf(Pt(100f, 100f), Pt(110f, 100f)))))
        assertFalse(isTap(listOf(listOf(Pt(1f, 1f)), listOf(Pt(2f, 2f)))))
    }

    @Test
    fun cellAtMatchesGeometry() {
        assertEquals(0, Page.cellAt(p, x(0.5), y(0.5)))
        assertEquals(20 * 15 + 14, Page.cellAt(p, x(14.99), y(20.99)))
        assertEquals(-1, Page.cellAt(p, x(-0.01), y(3.0)))
    }
}
