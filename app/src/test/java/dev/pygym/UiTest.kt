package dev.pygym

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.printToString
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.time.LocalDate

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w411dp-h891dp")
class UiTest {
    private val engine = FakeEngine()

    init {
        GymModel.engineFactory = { engine }
        GymModel.storeName = null   // fresh in-memory database per test
        GymModel.today = { LocalDate.of(2026, 12, 7) }
    }

    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    @After
    fun reset() {
        GymModel.engineFactory = { PythonEngine(it) }
        GymModel.storeName = "gym.db"
        GymModel.today = { LocalDate.now() }
    }

    private fun waitFor(tag: String) = try {
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag(tag)).fetchSemanticsNodes().isNotEmpty() }
    } catch (e: Throwable) {
        val tree = runCatching { rule.onRoot(useUnmergedTree = true).printToString() }.getOrElse { it.toString() }
        val vm = runCatching { androidx.lifecycle.ViewModelProvider(rule.activity)[GymModel::class.java].let { "loaded=${it.loaded} screen=${it.screen}" } }.getOrElse { it.toString() }
        throw AssertionError("Timed out waiting for $tag; $vm\n$tree", e)
    }

    private fun waitForText(text: String) = rule.waitUntil(10_000) {
        rule.onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().isNotEmpty()
    }

    private fun onboard() {
        waitFor("welcome")
        rule.onNodeWithTag("start").performScrollTo().performClick()
        waitFor("learn")
    }

    @Test
    fun onboardingLeadsToLearnAndPersists() {
        waitFor("welcome")
        rule.onNodeWithText("Español").performClick()
        rule.onNodeWithText("Empezar").performScrollTo().performClick()
        waitFor("learn")
        rule.onNodeWithText("Seguir").assertIsDisplayed()
        rule.onNodeWithText("¡Hola, mundo!").assertIsDisplayed()
    }

    @Test
    fun solvingALessonAwardsXpOnce() {
        onboard()
        rule.onNodeWithTag("nav-Settings").performClick()
        rule.onNodeWithTag("auto-run").performClick()
        rule.onNodeWithTag("nav-Learn").performClick()
        rule.onNodeWithTag("resume").performClick()
        waitFor("code-main.py")
        rule.onNodeWithTag("run").performClick()
        waitForText("Not yet")
        rule.onNodeWithTag("code-main.py").performTextReplacement("print(\"Hello, World!\")  # SOLVED")
        rule.onNodeWithText("Edited — result is out of date").assertIsDisplayed()
        rule.onNodeWithTag("run").performClick()
        waitForText("Correct!")
        waitForText("Solved! +20 XP")
        rule.onNodeWithTag("run").performClick()
        rule.waitUntil(5_000) { engine.runs == 3 }
        rule.runOnIdle { rule.activity.onBackPressedDispatcher.onBackPressed() }
        rule.onNodeWithTag("nav-Progress").performClick()
        waitFor("progress")
        rule.onNodeWithTag("xp").assertExists()
        rule.onNodeWithText("20").assertExists()
        rule.onNodeWithText("First steps").assertExists()
    }

    @Test
    fun errorsAreExplainedAndDebugShowsSteps() {
        onboard()
        rule.onNodeWithTag("resume").performClick()
        waitFor("code-main.py")
        rule.onNodeWithTag("code-main.py").performTextReplacement("raise\nif x\n  pass")
        // Automatic checking runs after the pause.
        waitFor("error-card")
        rule.onNodeWithText("Add a colon", substring = true).assertIsDisplayed()
        rule.onNodeWithTag("code-main.py").performTextReplacement("n = 3")
        rule.onNodeWithTag("debug").performClick()
        waitFor("step-label")
        rule.onNodeWithText("Step 1 of 1").assertIsDisplayed()
        assertTrue(engine.lastPayload!!.getBoolean("debug"))
    }

    @Test
    fun playgroundProjectsUseTheirOwnInput() {
        onboard()
        rule.onNodeWithTag("nav-Playground").performClick()
        waitFor("new-project")
        // Compose dialogs never go idle under Robolectric (API 34+), so create the
        // project through the model; the dialog itself is covered on device.
        rule.runOnIdle {
            androidx.lifecycle.ViewModelProvider(rule.activity)[GymModel::class.java].createProject("Scratch")
        }
        waitFor("stdin")
        rule.onNodeWithTag("stdin").performTextReplacement("Ada")
        rule.onNodeWithText("Run with this input").performClick()
        rule.waitUntil(5_000) { engine.lastPayload?.getString("input") == "Ada" }
        assertEquals(0, engine.lastPayload!!.getJSONArray("checks").length())
        rule.runOnIdle { rule.activity.onBackPressedDispatcher.onBackPressed() }
        waitFor("project-Scratch")
    }
}
