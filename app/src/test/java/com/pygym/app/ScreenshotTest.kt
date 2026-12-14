package com.pygym.app

import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import android.content.Context
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.assertTextContains
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Before
import androidx.lifecycle.ViewModelProvider
import com.pygym.app.data.AppViewModel
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Drives the real app through its main flows and captures screenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ScreenshotTest {
    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<MainActivity>()

    @Before
    fun resetProgress() {
        rule.activityRule.scenario.onActivity {
            val vm = ViewModelProvider(it)[AppViewModel::class.java]
            vm.store.reset()
            vm.setThemeMode(com.pygym.app.data.ThemeMode.SYSTEM)
        }
        rule.waitForIdle()
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("build/screenshots/$name.png")

    private fun waitForText(text: String) = rule.waitUntil(5_000) {
        rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()
    }

    @Test
    fun learnFlow() {
        waitForText("Course modules")
        shot("01_home")

        rule.onNodeWithText("Lesson 1: What Is Python?").performClick()
        waitForText("Practice quiz")
        shot("02_lesson")
        rule.onNodeWithTag("lessonScroll").performScrollToNode(hasText("Examples"))
        shot("03_lesson_examples")

        rule.onNodeWithTag("lessonScroll").performScrollToNode(hasText("Start quiz"))
        rule.onNodeWithText("Start quiz").performClick()
        waitForText("Question 1 of 3")
        rule.onNodeWithText("Guido van Rossum").performClick()
        rule.onNodeWithText("Check answer").performClick()
        shot("04_quiz_feedback")

        rule.onNodeWithText("Next question").performClick()
        rule.onNodeWithText("Code is executed by an interpreter, statement by statement").performClick()
        rule.onNodeWithText("Check answer").performClick()
        rule.onNodeWithText("Next question").performClick()
        rule.onAllNodesWithText("Hi there").onFirst().performClick()   // wrong on purpose
        rule.onNodeWithText("Check answer").performClick()
        shot("05_quiz_wrong")
        rule.onNodeWithText("See results").performClick()
        waitForText("Lesson complete!")
        shot("06_quiz_result")

        rule.onNodeWithText("Next lesson →").performClick()
        waitForText("The print() Function")
        rule.onNodeWithContentDescription("Back").performClick()
        waitForText("Course modules")
        shot("07_home_after_progress")
    }

    @Test
    fun moduleSearchAndProgress() {
        waitForText("Course modules")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Object-Oriented Programming"))
        rule.onNodeWithText("Object-Oriented Programming").performClick()
        waitForText("Classes and Objects")
        shot("08_module")
        rule.onNodeWithContentDescription("Back").performClick()

        rule.onNodeWithText("Search").performClick()
        rule.onNode(hasSetTextAction()).performTextInput("decorator")
        waitForText("Decorators")
        shot("09_search")

        rule.onNodeWithText("Progress").performClick()
        waitForText("By level")
        shot("10_progress")
    }

    @Test
    fun advancedLessonRendersCode() {
        waitForText("Course modules")
        rule.onNodeWithText("Search").performClick()
        rule.onNode(hasSetTextAction()).performTextInput("asyncio Tasks")
        waitForText("asyncio Tasks and gather")
        rule.onNodeWithText("asyncio Tasks and gather").performClick()
        waitForText("Practice quiz")
        rule.onNodeWithTag("lessonScroll").performScrollToNode(hasText("Examples"))
        shot("11_advanced_lesson")
    }

    @Test
    fun tryItOpensPlayground() {
        waitForText("Course modules")
        rule.onNodeWithText("Lesson 1: What Is Python?").performClick()
        waitForText("Practice quiz")
        rule.onNodeWithTag("lessonScroll").performScrollToNode(hasText("▶  Try it in the Playground"))
        rule.onAllNodesWithText("▶  Try it in the Playground").onFirst().performClick()
        waitForText("Python Playground")
        rule.onNodeWithTag("codeEditor").assertTextContains("print(\"Hello, world!\")", substring = true)
        rule.onNodeWithText("Input").performClick()
        shot("12_playground")
    }

    @Test
    fun securityModule() {
        waitForText("Course modules")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Defensive Security with Python"))
        rule.onNodeWithText("Defensive Security with Python").performClick()
        waitForText("The Security Mindset")
        shot("13_security_module")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Preventing SQL Injection"))
        rule.onNodeWithText("Preventing SQL Injection").performClick()
        waitForText("Practice quiz")
        rule.onNodeWithTag("lessonScroll").performScrollToNode(hasText("Examples"))
        shot("14_security_lesson")
    }

    @Test
    fun practiceTab() {
        waitForText("Course modules")
        rule.onNodeWithText("Practice").performClick()
        waitForText("Review your mistakes")
        shot("15_practice")

        rule.onNodeWithText("Temperature Converter").performClick()
        waitForText("Run tests")
        shot("16_challenge")
        rule.onNodeWithContentDescription("Back").performClick()

        rule.onNodeWithTag("practiceList").performScrollToNode(hasText("1. Getting Started"))
        shot("17_exams")
        rule.onAllNodesWithText("Not taken").onFirst().performClick()
        waitForText("Question 1 of 20")
        shot("18_exam")
    }

    @Test
    fun missedQuestionsAppearInReview() {
        waitForText("Course modules")
        rule.activityRule.scenario.onActivity {
            val store = ViewModelProvider(it)[AppViewModel::class.java].store
            store.recordAnswer("1:0", right = false)
            store.recordAnswer("5:2", right = false)
        }
        rule.onNodeWithText("Practice").performClick()
        waitForText("2 questions to master")
        rule.onNodeWithText("Review your mistakes").performClick()
        waitForText("Question 1 of 2")
        shot("19_review")
    }

    @Test
    @Config(qualifiers = "+night")
    fun darkModeLevelsAreReadable() {
        waitForText("Course modules")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Professional Python"))
        shot("20_dark_modules")
    }

    @Test
    fun lightModeLevels() {
        waitForText("Course modules")
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Advanced Python"))
        shot("21_light_modules")
    }

    @Test
    fun darkModeToggleInSettings() {
        waitForText("Course modules")
        rule.onNodeWithContentDescription("Settings").performClick()
        waitForText("Dark mode")
        shot("22_settings_light")
        rule.onNodeWithTag("darkModeSwitch").performClick()
        waitForText("On")
        shot("23_settings_dark")
        rule.onNodeWithContentDescription("Back").performClick()
        rule.onNode(hasScrollAction()).performScrollToNode(hasText("Professional Python"))
        shot("24_home_dark_toggle")
    }
}
