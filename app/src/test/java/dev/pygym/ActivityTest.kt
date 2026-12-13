package dev.pygym

import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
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
    }

    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    @Test
    fun sessionSurvivesRecreation() {
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("start")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithTag("start").performClick()
        rule.waitUntil(10_000) { rule.onAllNodes(hasTestTag("resume")).fetchSemanticsNodes().isNotEmpty() }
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
