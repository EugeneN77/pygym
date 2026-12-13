package dev.pygym

import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.printToString
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ActivityTest {
    init {
        GymModel.engineFactory = { FakeEngine() }
        GymModel.storeName = null   // fresh in-memory database; the ViewModel keeps it across recreation
    }

    @org.junit.After
    fun reset() {
        GymModel.engineFactory = { PythonEngine(it) }
        GymModel.storeName = "gym.db"
    }

    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    @Test
    fun sessionSurvivesRecreation() {
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("start")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("start").performScrollTo().performClick()
        try {
            rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("resume")).fetchSemanticsNodes().isNotEmpty() }
        } catch (e: Throwable) {
            throw AssertionError(rule.onRoot(useUnmergedTree = true).printToString(), e)
        }
        rule.onNodeWithTag("resume").performClick()
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("code-main.py")).fetchSemanticsNodes().isNotEmpty() }
        rule.activityRule.scenario.recreate()
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("code-main.py")).fetchSemanticsNodes().isNotEmpty() }
        rule.activityRule.scenario.onActivity { a ->
            val model = androidx.lifecycle.ViewModelProvider(a)[GymModel::class.java]
            assertNotNull(model.session)
            assertEquals("hello", model.session!!.id)
        }
    }
}
