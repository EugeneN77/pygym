package com.pygym.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.pygym.app.data.Level

val PyBlue = Color(0xFF306998)
val PyYellow = Color(0xFFFFD43B)
val Success = Color(0xFF2E7D32)
val Danger = Color(0xFFC62828)

fun levelColor(level: Level) = when (level) {
    Level.BEGINNER -> Color(0xFF2E7D32)
    Level.INTERMEDIATE -> Color(0xFFEF6C00)
    Level.ADVANCED -> Color(0xFF6A1B9A)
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
fun PyGymTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    // Fixed Python-branded palette (no dynamic color) so the app keeps its identity.
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
