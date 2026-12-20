package app.blokkies.game

import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.TestWords
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GameTest {
    private fun puzzle(d: Difficulty, n: Int = 7, style: Style = Style.NEWS): Puzzle =
        PuzzleFactory.make(PuzzleSpec(Lang.EN, style, d, number = n), TestWords.of("en"))

    private fun wrongLetter(p: Puzzle, cell: Int) = if (p.solution[cell] == 'Q') 'Z' else 'Q'

    @Test
    fun typeAdvancesAndSkipsGiven() {
        // Find an EASY word with a filled-in letter that has open squares either side.
        var found = false
        for (n in 1..30) {
            val p = puzzle(Difficulty.EASY, n)
            for (w in p.words) {
                val c = p.cellsOf(w)
                val k = (1 until c.size - 1).firstOrNull { p.given[c[it]] && !p.given[c[it - 1]] && !p.given[c[it + 1]] } ?: continue
                val g = Game(p, Difficulty.EASY)
                g.select(w)
                g.tap(c[k - 1])
                assertEquals(w, g.currentWord())
                g.type('X')
                assertEquals('X', g.entries[c[k - 1]])
                assertEquals("cursor skips the filled-in letter", c[k + 1], g.cursor)
                assertEquals(p.solution[c[k]], g.entries[c[k]])
                found = true; break
            }
            if (found) break
        }
        assertTrue("no suitable word found", found)
    }

    @Test
    fun backspaceStepsBack() {
        val p = puzzle(Difficulty.HARD)
        val w = p.words.first { it.length >= 3 }
        val c = p.cellsOf(w)
        val g = Game(p, Difficulty.HARD)
        g.select(w)
        assertEquals(c[0], g.cursor)
        g.type('A'); g.type('B')
        assertEquals(c[2], g.cursor)
        g.backspace()
        assertEquals(c[1], g.cursor)
        assertEquals(' ', g.entries[c[1]])
        assertEquals('A', g.entries[c[0]])
        g.backspace()
        assertEquals(c[0], g.cursor)
        assertEquals(' ', g.entries[c[0]])
    }

    @Test
    fun tapTogglesDirection() {
        val p = puzzle(Difficulty.MEDIUM)
        val cross = (0 until p.size).first { p.acrossWord[it] >= 0 && p.downWord[it] >= 0 }
        val g = Game(p, Difficulty.MEDIUM)
        g.tap(cross)
        assertEquals(cross, g.cursor)
        val before = g.down
        g.tap(cross)
        assertEquals(!before, g.down)
        assertEquals(cross, g.cursor)
    }

    @Test
    fun tapOnBlockDoesNothing() {
        val p = puzzle(Difficulty.MEDIUM)
        val block = (0 until p.size).first { !p.isLetter(it) }
        val g = Game(p, Difficulty.MEDIUM)
        val cur = g.cursor
        g.tap(block)
        assertEquals(cur, g.cursor)
    }

    @Test
    fun tapClueSelectsAnswer() {
        val p = puzzle(Difficulty.MEDIUM, style = Style.ARROW)
        val cell = (0 until p.size).first { p.clueAcross[it] >= 0 && p.clueDown[it] >= 0 }
        val g = Game(p, Difficulty.MEDIUM)
        g.tapClue(cell, lowerHalf = true)
        assertEquals(p.words[p.clueDown[cell]], g.currentWord())
        g.tapClue(cell, lowerHalf = false)
        assertEquals(p.words[p.clueAcross[cell]], g.currentWord())
    }

    @Test
    fun writeOnGivenIsRejected() {
        val p = puzzle(Difficulty.EASY)
        val given = (0 until p.size).first { p.given[it] }
        val g = Game(p, Difficulty.EASY)
        assertFalse(g.write(given, wrongLetter(p, given)))
        assertEquals(p.solution[given], g.entries[given])
        val open = (0 until p.size).first { p.isLetter(it) && !p.given[it] }
        assertTrue(g.write(open, 'K'))
        assertEquals('K', g.entries[open])
        assertEquals(open, g.cursor)
    }

    @Test
    fun liveCheckOnlyOnEasy() {
        val easy = puzzle(Difficulty.EASY)
        val ge = Game(easy, Difficulty.EASY)
        val oe = (0 until easy.size).first { easy.isLetter(it) && !easy.given[it] }
        ge.write(oe, wrongLetter(easy, oe))
        assertTrue(oe in ge.wrong)
        ge.write(oe, easy.solution[oe])
        assertFalse(oe in ge.wrong)

        val med = puzzle(Difficulty.MEDIUM)
        val gm = Game(med, Difficulty.MEDIUM)
        val om = (0 until med.size).first { med.isLetter(it) && !med.given[it] }
        gm.write(om, wrongLetter(med, om))
        assertTrue(gm.wrong.isEmpty())
        assertEquals(1, gm.check())
        assertTrue(om in gm.wrong)
    }

    @Test
    fun expertCannotReveal() {
        val p = puzzle(Difficulty.EXPERT)
        val g = Game(p, Difficulty.EXPERT)
        val before = g.entriesString()
        assertFalse(g.revealLetter())
        assertFalse(g.revealWord())
        assertEquals(before, g.entriesString())
        val m = Game(puzzle(Difficulty.HARD), Difficulty.HARD)
        assertTrue(m.revealLetter())
    }

    @Test
    fun solvedWhenAllCorrect() {
        val p = puzzle(Difficulty.MEDIUM)
        val g = Game(p, Difficulty.MEDIUM)
        assertFalse(g.solved)
        for (w in p.words) { g.select(w); g.revealWord() }
        assertTrue(g.solved)
        assertEquals(1f, g.progress())
    }

    @Test
    fun restoresFromSavedString() {
        val p = puzzle(Difficulty.MEDIUM)
        val g = Game(p, Difficulty.MEDIUM)
        g.select(p.words[3]); g.type('R'); g.type('S')
        val saved = g.entriesString()
        assertEquals(p.size, saved.length)
        val h = Game(p, Difficulty.MEDIUM, saved)
        assertEquals(saved, h.entriesString())
        assertTrue(h.progress() > 0f)
    }

    @Test
    fun clearKeepsGiven() {
        val p = puzzle(Difficulty.EASY)
        val g = Game(p, Difficulty.EASY)
        for (w in p.words.take(5)) { g.select(w); g.type('A') }
        g.clearAll()
        for (i in 0 until p.size) {
            val expect = if (p.given[i]) p.solution[i] else ' '
            assertEquals(expect, g.entries[i])
        }
        assertEquals(0f, g.progress())
    }

    @Test
    fun nextWordCyclesInOrder() {
        val p = puzzle(Difficulty.MEDIUM)
        val g = Game(p, Difficulty.MEDIUM)
        val order = g.orderedWords
        assertEquals(order.filter { !it.down }.map { it.number }.sorted(), order.filter { !it.down }.map { it.number })
        assertTrue(order.indexOfFirst { it.down } > order.indexOfLast { !it.down })
        g.select(order.last())
        g.nextWord(1)
        assertEquals(order.first(), g.currentWord())
    }

    private fun typeWord(g: Game, p: Puzzle, w: app.blokkies.puzzle.Word) {
        g.select(w)
        repeat(w.length) {
            if (p.cellsOf(w).none { g.entries[it] == ' ' }) return
            g.type(p.solution[g.cursor])
        }
    }

    @Test
    fun finishingAWordJumpsToTheNextUnfinishedOne() {
        val p = puzzle(Difficulty.HARD)
        val g = Game(p, Difficulty.HARD)
        val o = g.orderedWords
        typeWord(g, p, o[1])
        typeWord(g, p, o[0])
        assertEquals("skips the finished word 2", o[2], g.currentWord())
        assertEquals(p.cellsOf(o[2])[0], g.cursor)
    }

    @Test
    fun typingTheLastSquareWithGapsGoesBackToTheFirstGap() {
        val p = puzzle(Difficulty.HARD)
        val g = Game(p, Difficulty.HARD)
        val w = g.orderedWords.first { it.length >= 3 }
        val c = p.cellsOf(w)
        g.select(w)
        g.tap(c.last())
        g.type('A')
        assertEquals(w, g.currentWord())
        assertEquals(c[0], g.cursor)
    }

    @Test
    fun correctingAFinishedWordStaysInItUntilTheEnd() {
        val p = puzzle(Difficulty.HARD)
        val g = Game(p, Difficulty.HARD)
        val w = g.orderedWords[0]
        val c = p.cellsOf(w)
        typeWord(g, p, w)
        g.select(w)
        g.type('Q')
        assertEquals(w, g.currentWord())
        assertEquals(c[1], g.cursor)
        for (k in 1 until c.size) g.type(p.solution[c[k]])
        assertEquals(g.orderedWords[1], g.currentWord())
    }

    @Test
    fun finishingTheLastWordStaysPut() {
        val p = puzzle(Difficulty.HARD)
        val g = Game(p, Difficulty.HARD)
        for (w in g.orderedWords) typeWord(g, p, w)
        assertTrue(g.solved)
        assertEquals(g.orderedWords.last(), g.currentWord())
    }

    @Test
    fun writingTheLastLetterJumpsToo() {
        val p = puzzle(Difficulty.HARD)
        val g = Game(p, Difficulty.HARD)
        val o = g.orderedWords
        g.select(o[0])
        for (i in p.cellsOf(o[0])) assertTrue(g.write(i, p.solution[i]))
        assertEquals(o[1], g.currentWord())
    }
}
