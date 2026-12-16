package com.pygym.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val PyBlue = Color(0xFF4B8BBE)
val PyYellow = Color(0xFFFFD43B)
val Success = Color(0xFF3FB950)
val ErrorRed = Color(0xFFF85149)
val CodeBg = Color(0xFF161B22)
val CodeFg = Color(0xFFE6EDF3)
val CodeHeader = Color(0xFF0D1117)
val ConsoleBg = Color(0xFF0A0F14)
val Muted = Color(0xFF8B949E)

private val Dark = darkColorScheme(
    primary = PyBlue,
    onPrimary = Color.White,
    secondary = PyYellow,
    onSecondary = Color(0xFF1E1E1E),
    background = Color(0xFF0F1720),
    surface = Color(0xFF0F1720),
    surfaceVariant = Color(0xFF1B2633),
    surfaceContainer = Color(0xFF16202B),
    surfaceContainerHigh = Color(0xFF1B2633),
    onSurface = Color(0xFFE6EDF3),
    onSurfaceVariant = Color(0xFFA9B4C2),
    outline = Color(0xFF3A4757),
)

private val Light = lightColorScheme(
    primary = Color(0xFF306998),
    onPrimary = Color.White,
    secondary = Color(0xFFB58900),
    surfaceVariant = Color(0xFFE8EEF5),
    surfaceContainer = Color(0xFFF1F5F9),
    surfaceContainerHigh = Color(0xFFE8EEF5),
)

@Composable
fun PyGymTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Dark else Light, content = content)
}
