package com.pygym.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import com.pygym.app.data.Level

val PyBlue = Color(0xFF306998)
val PyYellow = Color(0xFFFFD43B)
/*
 * Colorblind-safe palette, based on Okabe & Ito's "Color Universal Design" set, which stays
 * distinguishable with protanopia, deuteranopia and tritanopia. Every color has a light- and a
 * dark-theme variant with at least 4.5:1 contrast for text, and color is never the only signal:
 * levels also show 1-3 bars, right/wrong answers also show ✓/✗ and a word.
 */
private val dark: Boolean @Composable @ReadOnlyComposable get() = !MaterialTheme.colorScheme.isLight()

/** Right / passed: bluish green. */
val Success: Color @Composable @ReadOnlyComposable get() = if (dark) Color(0xFF4FD1A8) else Color(0xFF007A5A)

/** Wrong / failed: vermillion (orange-red), distinct from the bluish green for red-green colorblindness. */
val Danger: Color @Composable @ReadOnlyComposable get() = if (dark) Color(0xFFFF9A5C) else Color(0xFFB34700)

@Composable
@ReadOnlyComposable
fun levelColor(level: Level): Color = when (level) {
    Level.BEGINNER -> if (dark) Color(0xFF56B4E9) else Color(0xFF0072B2)      // sky blue / blue
    Level.INTERMEDIATE -> if (dark) Color(0xFFE69F00) else Color(0xFFA86400)  // orange
    Level.ADVANCED -> if (dark) Color(0xFFCC79A7) else Color(0xFF9C4A7B)      // reddish purple
}

/** Text drawn on a solid [levelColor] fill. */
@Composable
@ReadOnlyComposable
fun onLevelColor(): Color = if (dark) Color.Black else Color.White

/** Number of bars shown next to a level, so levels can be told apart without color. */
fun levelBars(level: Level) = when (level) {
    Level.BEGINNER -> "▮▯▯"
    Level.INTERMEDIATE -> "▮▮▯"
    Level.ADVANCED -> "▮▮▮"
}

private fun androidx.compose.material3.ColorScheme.isLight() = background.luminance() > 0.5f

private val Light = lightColorScheme(
    primary = PyBlue,
    secondary = Color(0xFF8A6D00),
    secondaryContainer = Color(0xFFFFF0B3),
    tertiary = Color(0xFF4B8BBE),
)
private val Dark = darkColorScheme(
    primary = Color(0xFF8CC4F0),
    secondary = PyYellow,
    tertiary = Color(0xFF9CCBF0),
)

@Composable
fun PyGymTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    // Fixed Python-branded palette (no dynamic color) so the app keeps its identity.
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
