package app.blokkies.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.sp
import app.blokkies.ui.page.PageColors

/** The graphite surroundings of the page, from the prototype. */
data class Chrome(
    val desk: Color, val bar: Color, val key: Color, val text: Color, val dim: Color,
    val hl: Color, val paper: Color, val ink: Color, val red: Color, val page: PageColors,
) {
    companion object {
        private val text = Color(0xFFF4F2EE)
        private val dim = Color(0xFFB9B6AF)
        private val hl = Color(0xFFFFD60A)
        private val ink = Color(0xFF15171A)
        private val red = Color(0xFFFF5A5F)
        val light = Chrome(Color(0xFF2A2D31), Color(0xFF1F2124), Color(0xFF43474D), text, dim, hl, Color.White, ink, red, PageColors.light)
        val dark = Chrome(Color(0xFF141517), Color(0xFF0C0D0E), Color(0xFF2A2D31), text, dim, hl, Color(0xFFE6E3DC), ink, red, PageColors.dark)
    }
}

val LocalChrome = staticCompositionLocalOf { Chrome.light }

@Composable
fun BlokkiesTheme(content: @Composable () -> Unit) {
    val c = if (isSystemInDarkTheme()) Chrome.dark else Chrome.light
    val scheme = darkColorScheme(
        primary = c.hl, onPrimary = c.ink, background = c.desk, onBackground = c.text,
        surface = c.paper, onSurface = c.ink, surfaceContainer = c.paper, surfaceContainerLow = c.paper,
        surfaceContainerHigh = c.paper, surfaceVariant = c.paper, onSurfaceVariant = c.ink,
    )
    CompositionLocalProvider(LocalChrome provides c) {
        MaterialTheme(colorScheme = scheme) {
            ProvideTextStyle(TextStyle(fontFamily = AppFonts.franklin, fontSize = 16.sp, lineHeight = 23.sp), content)
        }
    }
}
