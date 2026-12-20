package app.blokkies.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import app.blokkies.data.Progress
import app.blokkies.data.Settings
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.TestWords
import app.blokkies.ui.home.HomeScreen
import app.blokkies.ui.home.LanguageScreen
import app.blokkies.ui.home.PuzzleSource
import app.blokkies.ui.home.SettingsScreen
import app.blokkies.ui.home.StylePickScreen
import app.blokkies.ui.home.homeState
import app.blokkies.ui.play.PlayScreen
import app.blokkies.ui.theme.BlokkiesTheme
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** Renders each screen on the JVM to build/outputs/roborazzi, to look at by eye. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp", sdk = [35])
class ScreenshotTest {
    @get:Rule val compose = createComposeRule()
    @get:Rule val tmp = TemporaryFolder()

    private val clock = Clock.fixed(Instant.parse("2026-12-20T08:00:00Z"), ZoneId.of("Africa/Johannesburg"))
    private val settings = Settings(Lang.EN, Style.ARROW, Difficulty.MEDIUM)
    private val source = PuzzleSource { spec -> PuzzleFactory.make(spec, TestWords.of(spec.lang.code)) }

    private fun shot(name: String, content: @Composable () -> Unit) {
        compose.mainClock.autoAdvance = false
        compose.setContent { BlokkiesTheme(content) }
        compose.mainClock.advanceTimeBy(600)
        compose.onRoot().captureRoboImage("build/outputs/roborazzi/$name.png")
    }

    @Test fun language() = shot("1-language") { LanguageScreen(onPick = {}) }

    @Test fun stylePick() = shot("2-stylepick") {
        StylePickScreen(Strings.en, Lang.EN, Difficulty.MEDIUM, clock, source, onPick = {})
    }

    @Test fun home() {
        val progress = mapOf("en:arrow:medium:n:4821" to Progress("", 300, false, percent = 35))
        val ui = homeState(settings, clock, listOf("en:arrow:medium:n:4821", "en:arrow:medium:n:77")) { progress[it] }
        shot("3-home") {
            HomeScreen(ui, Strings.en, clock, source, progressOf = { null }, onPlay = {}, onSettings = {})
        }
    }

    @Test fun settings() = shot("4-settings") {
        SettingsScreen(settings, Strings.en, clock, source, handwritingReady = false, onChange = {}, onBack = {})
    }

    private fun play(name: String, spec: PuzzleSpec, keyboard: Boolean = true) {
        val vm = testPlayViewModel(spec, tmp)
        vm.onCheck()
        shot(name) {
            PlayScreen(vm, settings.copy(style = spec.style, keyboardShown = keyboard), Strings.of(spec.lang), onSettings = {}, onBack = {}, onNextPuzzle = {})
        }
    }

    @Test fun playArrow() = play("5-play-arrow", PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.MEDIUM, date = LocalDate.of(2026, 12, 20)))

    @Test fun playNews() = play("6-play-news", PuzzleSpec(Lang.AF, Style.NEWS, Difficulty.EASY, date = LocalDate.of(2026, 12, 20)))

    @Test fun playPen() = play("7-play-pen", PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.HARD, number = 12), keyboard = false)
}
