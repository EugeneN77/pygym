package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Level

@Composable
fun LevelChip(level: Level, modifier: Modifier = Modifier) {
    // Solid fill + high-contrast text, and bars so the level is readable without color.
    Text(
        "${levelBars(level)} ${level.label.uppercase()}",
        color = onLevelColor(), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.6.sp,
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(levelColor(level))
            .padding(horizontal = 9.dp, vertical = 3.dp)
    )
}

@Composable
fun ProgressRing(fraction: Float, size: Dp, stroke: Dp, color: Color = MaterialTheme.colorScheme.primary, content: @Composable () -> Unit) {
    Box(contentAlignment = Alignment.Center) {
        CircularProgressIndicator(
            progress = { fraction.coerceIn(0f, 1f) }, modifier = Modifier.size(size), strokeWidth = stroke,
            color = color, trackColor = color.copy(alpha = 0.18f), gapSize = 0.dp,
        )
        content()
    }
}

@Composable
fun NumberBadge(n: Int, done: Boolean, modifier: Modifier = Modifier) {
    val bg = if (done) Success else MaterialTheme.colorScheme.surfaceVariant
    val fg = if (done) onLevelColor() else MaterialTheme.colorScheme.onSurfaceVariant
    Box(modifier.size(36.dp).clip(CircleShape).background(bg), contentAlignment = Alignment.Center) {
        Text(if (done) "✓" else "$n", color = fg, fontWeight = FontWeight.Bold, fontSize = if (done) 16.sp else 13.sp)
    }
}

/** Whole-number percentage that never shows 0% once something is done, nor 100% before everything is. */
fun percent(done: Int, total: Int): Int = when {
    total == 0 || done == 0 -> 0
    done >= total -> 100
    else -> (done * 100 / total).coerceIn(1, 99)
}
