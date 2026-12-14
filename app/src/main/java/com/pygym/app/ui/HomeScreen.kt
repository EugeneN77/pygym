package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Course
import com.pygym.app.data.Module
import com.pygym.app.data.Progress

@Composable
fun HomeScreen(
    course: Course, progress: Progress, onModule: (Int) -> Unit, onLesson: (Int) -> Unit, onSettings: () -> Unit = {},
) {
    val total = course.lessons.size
    val done = course.lessons.count { progress.isDone(it.id) }
    val nextLesson = progress.lastLessonId?.let { course.lesson(it) }?.takeIf { !progress.isDone(it.id) }
        ?: course.lessons.firstOrNull { !progress.isDone(it.id) }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(Brush.linearGradient(listOf(Color(0xFF306998), Color(0xFF1E4466))))
                    .padding(20.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("PyGym", color = PyYellow, fontWeight = FontWeight.Black, fontSize = 26.sp)
                            IconButton(onClick = onSettings, modifier = Modifier.size(36.dp).padding(start = 4.dp)) {
                                Icon(Icons.Filled.Settings, contentDescription = "Settings", tint = Color.White.copy(alpha = 0.85f))
                            }
                        }
                        Text("Python from zero to expert", color = Color.White.copy(alpha = 0.85f), fontSize = 14.sp)
                        Spacer(Modifier.height(14.dp))
                        Text("$done / $total lessons", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    }
                    ProgressRing(done.toFloat() / total, 84.dp, 9.dp, color = PyYellow) {
                        Text("${percent(done, total)}%", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    }
                }
                Spacer(Modifier.height(16.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatPill("🔥", "${progress.currentStreak}", "day streak", Modifier.weight(1f))
                    StatPill("⭐", "${progress.xp}", "XP", Modifier.weight(1f))
                    StatPill("🎯", "${progress.accuracy}%", "accuracy", Modifier.weight(1f))
                }
            }
        }
        if (nextLesson != null) {
            item {
                Card(
                    onClick = { onLesson(nextLesson.id) },
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(if (done == 0 && progress.lastLessonId == null) "START HERE" else "CONTINUE LEARNING", fontSize = 11.sp,
                                fontWeight = FontWeight.Bold, letterSpacing = 1.sp,
                                color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.7f))
                            Text("Lesson ${nextLesson.number}: ${nextLesson.title}",
                                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(nextLesson.summary, style = MaterialTheme.typography.bodyMedium, maxLines = 2,
                                overflow = TextOverflow.Ellipsis)
                        }
                        Spacer(Modifier.width(8.dp))
                        Text("▶", fontSize = 28.sp, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        } else {
            item {
                Card(shape = RoundedCornerShape(16.dp)) {
                    Text("🏆  You've completed every lesson. Congratulations, Pythonista!",
                        Modifier.padding(16.dp), style = MaterialTheme.typography.titleMedium)
                }
            }
        }
        item {
            Text("Course modules", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 8.dp))
        }
        items(course.modules, key = { it.id }) { m -> ModuleCard(m, progress) { onModule(m.id) } }
    }
}

@Composable
private fun StatPill(icon: String, value: String, label: String, modifier: Modifier) {
    Column(
        modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White.copy(alpha = 0.12f))
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("$icon $value", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text(label, color = Color.White.copy(alpha = 0.75f), fontSize = 11.sp)
    }
}

@Composable
fun ModuleCard(m: Module, progress: Progress, onClick: () -> Unit) {
    val done = m.lessons.count { progress.isDone(it.id) }
    val frac = done.toFloat() / m.lessons.size
    Card(onClick = onClick, shape = RoundedCornerShape(16.dp)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("MODULE ${m.id}", fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp,
                    color = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(8.dp))
                LevelChip(m.level)
                Spacer(Modifier.weight(1f))
                if (done == m.lessons.size) Text("✓ Done", color = Success, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
            Spacer(Modifier.height(4.dp))
            Text(m.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(m.description, style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                LinearProgressIndicator(
                    progress = { frac }, modifier = Modifier.weight(1f).height(6.dp).clip(RoundedCornerShape(3.dp)),
                    color = levelColor(m.level), trackColor = levelColor(m.level).copy(alpha = 0.15f), drawStopIndicator = {},
                )
                Spacer(Modifier.width(10.dp))
                Text("$done/${m.lessons.size}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
fun ModuleScreen(m: Module, progress: Progress, onLesson: (Int) -> Unit) {
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Column(Modifier.padding(bottom = 8.dp)) {
                LevelChip(m.level)
                Spacer(Modifier.height(6.dp))
                Text(m.description, style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        items(m.lessons, key = { it.id }) { l ->
            val done = progress.isDone(l.id)
            Card(shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().clickable { onLesson(l.id) }) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    NumberBadge(l.number, done)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(l.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(l.summary, style = MaterialTheme.typography.bodySmall, maxLines = 2,
                            overflow = TextOverflow.Ellipsis, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    progress.bestScores[l.id]?.let {
                        Spacer(Modifier.width(8.dp))
                        Text("$it%", fontSize = 12.sp, fontWeight = FontWeight.Bold,
                            color = if (it >= 60) Success else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (l.id in progress.bookmarks) Text("  🔖", fontSize = 14.sp)
                }
            }
        }
    }
}
