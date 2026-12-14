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
val Success = Color(0xFF2E7D32)
val Danger = Color(0xFFC62828)

@Composable
@ReadOnlyComposable
fun levelColor(level: Level) = when (level) {
    Level.BEGINNER -> Color(0xFF2E7D32)
    Level.INTERMEDIATE -> Color(0xFFEF6C00)
    // Light sky blue: easy to read on dark cards and distinct from green/orange for colorblind users.
    // A deeper blue is used in light theme, where the light shade would be too faint.
    Level.ADVANCED -> if (MaterialTheme.colorScheme.background.luminance() < 0.5f) Color(0xFF4FC3F7) else Color(0xFF0277BD)
}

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
fun PyGymTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    // Fixed Python-branded palette (no dynamic color) so the app keeps its identity.
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
