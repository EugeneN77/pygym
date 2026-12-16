package com.pygym.app

import android.graphics.Bitmap
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasScrollAction
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Walks through the main screens; also renders them to build/screenshots when -Dscreenshots=true. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-night-xxhdpi")
class ScreenshotTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private fun snap(name: String) {
        rule.waitForIdle()
        if (System.getProperty("screenshots") != "true") return
        val dir = File("build/screenshots").apply { mkdirs() }
        val view = rule.activity.window.decorView
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        rule.runOnUiThread { view.draw(android.graphics.Canvas(bmp)) }
        File(dir, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun waitForCourse() = rule.waitUntil(10_000) { rule.onAllNodesWithText("Day 1 of 90").fetchSemanticsNodes().isNotEmpty() }

    @Test fun walkthrough() {
        waitForCourse()
        snap("01-home")
        rule.onAllNodesWithText("Core Language", substring = true).onFirst().performClick()
        snap("02-block")
        rule.activity.runOnUiThread { rule.activity.openUnit("b1u01") }
        snap("03-unit")
        rule.activity.runOnUiThread { rule.activity.openLesson("b1u01-why-python-for-ai") }
        snap("04-lesson")
        rule.onNodeWithText("Code").performClick()
        snap("05-ide")
        rule.onNodeWithText("Projects").performClick()
        snap("06-projects")
        rule.onNodeWithText("Me").performClick()
        snap("07-me")
    }
}
