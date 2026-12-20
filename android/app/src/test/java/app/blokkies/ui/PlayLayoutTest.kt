package app.blokkies.ui

import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import app.blokkies.data.Settings
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.ui.play.PlayScreen
import app.blokkies.ui.theme.BlokkiesTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** All the moving-around controls sit in one dock between the page and the keyboard. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp", sdk = [35])
class PlayLayoutTest {
    @get:Rule val compose = createComposeRule()
    @get:Rule val tmp = TemporaryFolder()

    private val s = Strings.en
    private val nav = listOf(s.prevClue, s.nextClue, s.clues, s.zoomIn, s.zoomOut, s.wholePage, s.pen, s.keyboard)

    private fun show(keyboard: Boolean) {
        val spec = PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.MEDIUM, number = 7)
        val vm = testPlayViewModel(spec, tmp)
        val settings = Settings(Lang.EN, Style.NEWS, Difficulty.MEDIUM, keyboardShown = keyboard)
        compose.mainClock.autoAdvance = false
        compose.setContent { BlokkiesTheme { PlayScreen(vm, settings, s, onSettings = {}, onBack = {}, onNextPuzzle = {}) } }
        compose.mainClock.advanceTimeBy(600)
    }

    // Exactly one node each: onNodeWith... fails on duplicates, so no control appears twice.
    private fun box(desc: String) = compose.onNodeWithContentDescription(desc).getUnclippedBoundsInRoot()

    @Test
    fun navigationSitsBetweenPageAndKeyboard() {
        show(keyboard = true)
        val page = compose.onNodeWithTag("page").getUnclippedBoundsInRoot()
        val keys = box("Q")
        for (d in nav) {
            val b = box(d)
            assertTrue("$d is below the page", b.top >= page.bottom)
            assertTrue("$d is above the keyboard", b.bottom <= keys.top)
        }
    }

    @Test
    fun navigationStaysUnderThePageWithoutKeyboard() {
        show(keyboard = false)
        val page = compose.onNodeWithTag("page").getUnclippedBoundsInRoot()
        for (d in nav) assertTrue("$d is below the page", box(d).top >= page.bottom)
    }
}
