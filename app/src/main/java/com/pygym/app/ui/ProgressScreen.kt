package com.pygym.app.ui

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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Course
import com.pygym.app.data.Lesson
import com.pygym.app.data.Level
import com.pygym.app.data.Progress

@Composable
fun ProgressScreen(course: Course, progress: Progress, onLesson: (Int) -> Unit, onReset: () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    val total = course.lessons.size
    val done = course.lessons.count { progress.isDone(it.id) }
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Card(shape = RoundedCornerShape(16.dp)) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    ProgressRing(done.toFloat() / total, 96.dp, 10.dp) {
                        Text("${percent(done, total)}%", fontWeight = FontWeight.Bold, fontSize = 20.sp)
                    }
                    Spacer(Modifier.width(20.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("$done of $total lessons", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("⭐ ${progress.xp} XP earned")
                        Text("🔥 ${progress.currentStreak}-day streak (best ${progress.longestStreak})")
                        Text("🧠 ${progress.quizzesTaken} quizzes · ${progress.accuracy}% accuracy")
                        Text("🧩 ${progress.solvedChallenges.size}/${course.challenges.size} challenges · " +
                            "🏅 ${course.modules.count { progress.examPassed(it.id) }}/${course.modules.size} exams")
                    }
                }
            }
        }
        item { SectionTitle("By level") }
        item {
            Card(shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Level.entries.forEach { lvl ->
                        val ls = course.lessons.filter { it.level == lvl }
                        if (ls.isNotEmpty()) {
                            val d = ls.count { progress.isDone(it.id) }
                            Bar(lvl.label, d, ls.size, levelColor(lvl))
                        }
                    }
                }
            }
        }
        item { SectionTitle("By module") }
        item {
            Card(shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    course.modules.forEach { m ->
                        Bar("${m.id}. ${m.title}", m.lessons.count { progress.isDone(it.id) }, m.lessons.size, levelColor(m.level))
                    }
                }
            }
        }
        val marks = course.lessons.filter { it.id in progress.bookmarks }
        item { SectionTitle("Bookmarks") }
        if (marks.isEmpty()) {
            item { Text("Tap 🔖 on any lesson to save it here.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(marks, key = { it.id }) { LessonRow(it, progress) { onLesson(it.id) } }
        }
        item {
            TextButton(onClick = { confirm = true }, modifier = Modifier.padding(top = 16.dp)) {
                Text("Reset all progress", color = MaterialTheme.colorScheme.error)
            }
        }
    }
    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Reset progress?") },
            text = { Text("This clears completed lessons, scores, XP, streaks and bookmarks. It cannot be undone.") },
            confirmButton = { TextButton(onClick = { confirm = false; onReset() }) { Text("Reset") } },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun SectionTitle(t: String) =
    Text(t, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))

@Composable
private fun Bar(label: String, done: Int, total: Int, color: androidx.compose.ui.graphics.Color) {
    Column {
        Row {
            Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f), maxLines = 1,
                overflow = TextOverflow.Ellipsis)
            Text("$done/$total", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(4.dp))
        LinearProgressIndicator(
            progress = { done.toFloat() / total }, color = color, trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.14f),
            modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)), drawStopIndicator = {},
        )
    }
}

@Composable
fun LessonRow(l: Lesson, progress: Progress, onClick: () -> Unit) {
    Card(shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            NumberBadge(l.number, progress.isDone(l.id))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(l.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(l.summary, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            LevelChip(l.level)
        }
    }
}

@Composable
fun SearchScreen(course: Course, progress: Progress, onLesson: (Int) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    val results = remember(query, course) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) course.lessons
        else course.lessons.filter {
            it.title.lowercase().contains(q) || it.summary.lowercase().contains(q) || it.body.lowercase().contains(q)
        }.sortedByDescending { it.title.lowercase().contains(q) }
    }
    Column(Modifier.padding(horizontal = 16.dp)) {
        OutlinedTextField(
            value = query, onValueChange = { query = it }, singleLine = true,
            placeholder = { Text("Search lessons, e.g. \"dict\", \"decorator\"") },
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            shape = RoundedCornerShape(14.dp),
        )
        Text("${results.size} lessons", style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        LazyColumn(contentPadding = PaddingValues(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(results, key = { it.id }) { LessonRow(it, progress) { onLesson(it.id) } }
        }
    }
}
