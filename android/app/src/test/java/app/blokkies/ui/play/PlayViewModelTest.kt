package app.blokkies.ui.play

import app.blokkies.data.Progress
import app.blokkies.data.ProgressStore
import app.blokkies.data.RecentStore
import app.blokkies.ink.Pt
import app.blokkies.ink.Recogniser
import app.blokkies.ink.Stroke
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.TestWords
import app.blokkies.ui.page.Page
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

@OptIn(ExperimentalCoroutinesApi::class)
class PlayViewModelTest {
    @get:Rule val tmp = TemporaryFolder()

    private val spec = PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.EASY, number = 7)
    private fun puzzle(s: PuzzleSpec): Puzzle = PuzzleFactory.make(s, TestWords.of(s.lang.code))

    private class FakeRecogniser(val out: List<Char>) : Recogniser {
        override suspend fun recognise(strokes: List<Stroke>) = out
    }

    private fun TestScope.vm(store: ProgressStore, rec: Recogniser = FakeRecogniser("QRSTUVW".toList())) =
        PlayViewModel(
            spec, ::puzzle, store, RecentStore(File(tmp.root, "recent.json")), rec,
            scope = this, background = StandardTestDispatcher(testScheduler),
        )

    private fun store() = ProgressStore(tmp.newFolder())

    /** A "V" drawn across the middle of [cell]. */
    private fun vAt(p: Puzzle, cell: Int): List<Stroke> {
        val l = Page.cellLeft(p, cell)
        val t = Page.cellTop(p, cell)
        return listOf(listOf(Pt(l + 10, t + 8, 0), Pt(l + 20, t + 32, 50), Pt(l + 30, t + 8, 100)))
    }

    private fun Puzzle.openCell() = (0 until size).first { isLetter(it) && !given[it] }

    @Test fun savesAfterTyping() = runTest {
        val store = store()
        val vm = vm(store)
        advanceUntilIdle()
        val cell = vm.state.value.cursor
        vm.onType('A')
        advanceTimeBy(299); runCurrent()
        assertNull(store.load(spec.key))
        advanceTimeBy(2); runCurrent()
        assertEquals('A', store.load(spec.key)!!.entries[cell])
    }

    @Test fun restoresFromStore() = runTest {
        val store = store()
        val p = puzzle(spec)
        val cell = p.openCell()
        val saved = CharArray(p.size) { ' ' }.also { it[cell] = 'A' }
        store.save(spec.key, Progress(String(saved), 42, false))
        val vm = vm(store)
        advanceUntilIdle()
        assertEquals('A', vm.state.value.entries[cell])
        assertEquals(42, vm.state.value.seconds)
    }

    @Test fun inkOnGivenShowsToastAndKeepsLetter() = runTest {
        val vm = vm(store())
        advanceUntilIdle()
        val p = vm.state.value.puzzle!!
        val cell = (0 until p.size).first { p.given[it] }
        vm.onInk(vAt(p, cell))
        runCurrent()
        assertEquals(Toast.Given, vm.state.value.toast)
        assertEquals(p.solution[cell], vm.state.value.entries[cell])
    }

    @Test fun chipsReplaceLetter() = runTest {
        val vm = vm(store())
        advanceUntilIdle()
        val p = vm.state.value.puzzle!!
        val cell = p.openCell()
        vm.onInk(vAt(p, cell))
        runCurrent()
        assertEquals('Q', vm.state.value.entries[cell])
        assertEquals("RSTUV".toList(), vm.state.value.chips)
        vm.onChip('S')
        assertEquals('S', vm.state.value.entries[cell])
        assertTrue(vm.state.value.chips.isEmpty())
    }

    @Test fun timerStopsWhenSolved() = runTest {
        val vm = vm(store())
        advanceUntilIdle()
        vm.tick(); vm.tick()
        assertEquals(2, vm.state.value.seconds)
        repeat(vm.state.value.puzzle!!.words.size) { vm.onRevealWord(); vm.onNextWord(1) }
        assertTrue(vm.state.value.solved)
        vm.tick()
        assertEquals(2, vm.state.value.seconds)
    }

    @Test fun inkIsReadAfterPenRests() = runTest {
        val vm = vm(store())
        advanceUntilIdle()
        val p = vm.state.value.puzzle!!
        val cell = p.openCell()
        val s = vAt(p, cell)[0]
        vm.onInkStart(s[0].x, s[0].y, 0)
        vm.onInkMove(s[1].x, s[1].y, 50)
        vm.onInkEnd(s[2].x, s[2].y, 100)
        assertEquals(1, vm.state.value.ink.size)
        advanceTimeBy(649); runCurrent()
        assertEquals(' ', vm.state.value.entries[cell])
        advanceTimeBy(2); runCurrent()
        assertEquals('Q', vm.state.value.entries[cell])
        assertTrue(vm.state.value.ink.isEmpty())
    }

    @Test fun penTapSelectsSquare() = runTest {
        val vm = vm(store())
        advanceUntilIdle()
        val p = vm.state.value.puzzle!!
        val cell = (0 until p.size).last { p.isLetter(it) }
        val x = Page.cellLeft(p, cell) + 20
        val y = Page.cellTop(p, cell) + 20
        vm.onInkStart(x, y, 0)
        vm.onInkEnd(x + 1, y, 30)
        runCurrent()
        assertEquals(cell, vm.state.value.cursor)
        assertTrue(vm.state.value.ink.isEmpty())
        assertEquals(' ', vm.state.value.entries[cell].takeIf { !p.given[cell] } ?: ' ')
    }
}
