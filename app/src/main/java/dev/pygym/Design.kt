package dev.pygym

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val LocalSpanish = staticCompositionLocalOf { false }
val LocalCodeColors = staticCompositionLocalOf { CodeColors.Dark }

/** Picks the English or Spanish text for the current interface language. */
@Composable
fun tr(en: String, es: String) = if (LocalSpanish.current) es else en

@Composable
fun Tx.text() = pick(LocalSpanish.current)

@Immutable
data class CodeColors(
    val background: Color,
    val gutter: Color,
    val lineNumber: Color,
    val text: Color,
    val keyword: Color,
    val builtin: Color,
    val string: Color,
    val number: Color,
    val comment: Color,
    val operator: Color,
    val definition: Color,
    val errorLine: Color,
    val stepLine: Color,
    val success: Color,
    val warning: Color,
) {
    companion object {
        val Dark = CodeColors(
            background = Color(0xFF0B1020), gutter = Color(0xFF0E1428), lineNumber = Color(0xFF4A5675),
            text = Color(0xFFE3E8F4), keyword = Color(0xFFC792EA), builtin = Color(0xFF82AAFF),
            string = Color(0xFFC3E88D), number = Color(0xFFF78C6C), comment = Color(0xFF6B7A99),
            operator = Color(0xFF89DDFF), definition = Color(0xFFFFCB6B), errorLine = Color(0x40FF5370),
            stepLine = Color(0x3346D39A), success = Color(0xFF46D39A), warning = Color(0xFFFFB547),
        )
        val Light = CodeColors(
            background = Color(0xFFFBFCFF), gutter = Color(0xFFF0F2F8), lineNumber = Color(0xFF9AA3B8),
            text = Color(0xFF1C2333), keyword = Color(0xFF8E3FC4), builtin = Color(0xFF1F5FD6),
            string = Color(0xFF2F7D32), number = Color(0xFFC2410C), comment = Color(0xFF7A859C),
            operator = Color(0xFF0E7490), definition = Color(0xFF9A6700), errorLine = Color(0x33E53935),
            stepLine = Color(0x2E10A36B), success = Color(0xFF0E9F6E), warning = Color(0xFFB45309),
        )
    }
}

private val DarkScheme = darkColorScheme(
    primary = Color(0xFF46D39A), onPrimary = Color(0xFF00281A),
    primaryContainer = Color(0xFF113D2E), onPrimaryContainer = Color(0xFFB8F5DA),
    secondary = Color(0xFFFFB547), onSecondary = Color(0xFF3A2500),
    secondaryContainer = Color(0xFF4A3410), onSecondaryContainer = Color(0xFFFFE0B0),
    tertiary = Color(0xFF82AAFF), tertiaryContainer = Color(0xFF1C2C55),
    background = Color(0xFF0F1420), onBackground = Color(0xFFE3E8F4),
    surface = Color(0xFF0F1420), onSurface = Color(0xFFE3E8F4),
    surfaceVariant = Color(0xFF1E2638), onSurfaceVariant = Color(0xFFA9B3C9),
    surfaceContainer = Color(0xFF171E2E), surfaceContainerHigh = Color(0xFF1D2538),
    surfaceContainerLow = Color(0xFF131A28), surfaceContainerHighest = Color(0xFF242D42),
    outline = Color(0xFF3A4560), outlineVariant = Color(0xFF283149),
    error = Color(0xFFFF6B6B), errorContainer = Color(0xFF4A1C22), onErrorContainer = Color(0xFFFFD9D9),
)

private val LightScheme = lightColorScheme(
    primary = Color(0xFF0E9F6E), onPrimary = Color.White,
    primaryContainer = Color(0xFFD2F5E6), onPrimaryContainer = Color(0xFF00382A),
    secondary = Color(0xFFB45309), onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE8C7), onSecondaryContainer = Color(0xFF3A2500),
    tertiary = Color(0xFF1F5FD6), tertiaryContainer = Color(0xFFDCE6FF),
    background = Color(0xFFF6F7FB), onBackground = Color(0xFF1C2333),
    surface = Color(0xFFF6F7FB), onSurface = Color(0xFF1C2333),
    surfaceVariant = Color(0xFFE6E9F2), onSurfaceVariant = Color(0xFF4F5A72),
    surfaceContainer = Color(0xFFFFFFFF), surfaceContainerHigh = Color(0xFFF0F2F8),
    surfaceContainerLow = Color(0xFFFFFFFF), surfaceContainerHighest = Color(0xFFE6E9F2),
    outline = Color(0xFFC3C9D8), outlineVariant = Color(0xFFDDE1EB),
    error = Color(0xFFD32F2F), errorContainer = Color(0xFFFDE2E2), onErrorContainer = Color(0xFF5F1414),
)

val Mono = FontFamily.Monospace
val CodeStyle = TextStyle(fontFamily = Mono, fontSize = 14.sp, lineHeight = 21.sp)

@Composable
fun GymTheme(mode: ThemeMode, spanish: Boolean, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.System -> isSystemInDarkTheme()
        ThemeMode.Dark -> true
        ThemeMode.Light -> false
    }
    val base = Typography()
    val type = base.copy(
        headlineMedium = base.headlineMedium.copy(fontWeight = FontWeight.Bold),
        titleLarge = base.titleLarge.copy(fontWeight = FontWeight.SemiBold),
        titleMedium = base.titleMedium.copy(fontWeight = FontWeight.SemiBold),
    )
    CompositionLocalProvider(
        LocalSpanish provides spanish,
        LocalCodeColors provides if (dark) CodeColors.Dark else CodeColors.Light,
    ) {
        MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme, typography = type, content = content)
    }
}

val ColorScheme.isDark get() = background.luminance() < 0.5f
private fun Color.luminance() = 0.2126f * red + 0.7152f * green + 0.0722f * blue

@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    OutlinedCard(
        modifier = modifier,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        colors = androidx.compose.material3.CardDefaults.outlinedCardColors(
            containerColor = MaterialTheme.colorScheme.surfaceContainer,
        ),
    ) { Column(Modifier.padding(16.dp), content = content) }
}

@Composable
fun Pill(text: String, color: Color, modifier: Modifier = Modifier) {
    Box(
        modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.16f))
            .padding(horizontal = 10.dp, vertical = 3.dp)
    ) {
        Text(text, color = color, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
fun Dot(color: Color, modifier: Modifier = Modifier) {
    Box(modifier.size(8.dp).clip(CircleShape).background(color))
}

@Composable
fun <T> ChoiceRow(options: List<T>, selected: T, label: @Composable (T) -> String, onSelect: (T) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        options.forEach { option ->
            FilterChip(
                selected = option == selected,
                onClick = { onSelect(option) },
                label = { Text(label(option)) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                    selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                ),
            )
        }
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, modifier = modifier.fillMaxWidth().padding(top = 8.dp, bottom = 4.dp))
}

@Composable
fun difficultyColor(level: Int): Color = when (level) {
    0 -> MaterialTheme.colorScheme.primary
    1 -> MaterialTheme.colorScheme.tertiary
    else -> MaterialTheme.colorScheme.secondary
}
