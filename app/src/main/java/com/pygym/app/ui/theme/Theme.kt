package com.pygym.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val PyBlue = Color(0xFF3776AB)
val PyBlueLight = Color(0xFF8AB8E6)
val PyYellow = Color(0xFFFFD43B)
val Success = Color(0xFF2E9E5B)
val Danger = Color(0xFFD64545)

// Code blocks always use a dark palette for readability.
object CodeColors {
    val background = Color(0xFF111A24)
    val gutter = Color(0xFF5C6B7A)
    val text = Color(0xFFE3E9EF)
    val keyword = Color(0xFFC792EA)
    val builtin = Color(0xFF82AAFF)
    val string = Color(0xFFC3E88D)
    val number = Color(0xFFF78C6C)
    val comment = Color(0xFF6E7F8F)
    val decorator = Color(0xFFFFCB6B)
    val outputBg = Color(0xFF0B1218)
    val outputText = Color(0xFFCFD8DC)
    val error = Color(0xFFFF8A80)
}

private val Light = lightColorScheme(
    primary = PyBlue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD5E6F7),
    onPrimaryContainer = Color(0xFF0D2B45),
    secondary = Color(0xFF8A6D00),
    secondaryContainer = Color(0xFFFFF1B8),
    onSecondaryContainer = Color(0xFF3A2E00),
    tertiary = Success,
    background = Color(0xFFF7F9FB),
    surface = Color(0xFFF7F9FB),
    surfaceVariant = Color(0xFFE6ECF2),
)

private val Dark = darkColorScheme(
    primary = PyBlueLight,
    onPrimary = Color(0xFF0B2A44),
    primaryContainer = Color(0xFF1E3A5F),
    onPrimaryContainer = Color(0xFFD5E6F7),
    secondary = PyYellow,
    onSecondary = Color(0xFF3A2E00),
    secondaryContainer = Color(0xFF4A3C00),
    onSecondaryContainer = Color(0xFFFFF1B8),
    tertiary = Color(0xFF6FD39A),
    background = Color(0xFF0F1720),
    surface = Color(0xFF0F1720),
    surfaceVariant = Color(0xFF1C2733),
    surfaceContainer = Color(0xFF16212C),
)

@Composable
fun PyGymTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Dark else Light, content = content)
}
