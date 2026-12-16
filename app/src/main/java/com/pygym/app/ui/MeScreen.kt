package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Course
import com.pygym.app.data.Progress

@Composable
fun MeScreen(course: Course, progress: Progress, nav: Navigator) {
    var confirmReset by remember { mutableStateOf(false) }
    val lessonsDone = course.lessons.count { progress.isDone(it.id) }
    val challenges = course.lessons.count { it.challenge != null }
    val solved = course.lessons.count { it.challenge != null && progress.isSolved(it.id) }
    val steps = course.projects.sumOf { it.steps.size }
    val stepsDone = course.projects.sumOf { p -> p.steps.count { progress.isStepDone(it.id) } }
    LazyColumn(
        Modifier.fillMaxSize().statusBarsPadding(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { Text("📈 My progress", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold) }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("🔥", "${progress.streak()}", "day streak", Modifier.weight(1f))
                StatCard("📘", "$lessonsDone", "of ${course.lessons.size} lessons", Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("🎯", "$solved", "of $challenges challenges", Modifier.weight(1f))
                StatCard("🛠", "$stepsDone", "of $steps project steps", Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("✅", "${progress.quizScores.size}", "quizzes taken", Modifier.weight(1f))
                StatCard("▶", "${progress.codeRuns}", "programs run in the IDE", Modifier.weight(1f))
            }
        }
        item { SectionTitle("90-day map") }
        item { DayGrid(course, progress, nav) }
        item {
            Button(onClick = nav::openQuiz, modifier = Modifier.fillMaxWidth()) { Text("⚡ Quick quiz: 10 random questions") }
        }
        item {
            OutlinedButton(onClick = { nav.openUrl(course.videoUrl.ifBlank { course.videoAt(0) }) }, modifier = Modifier.fillMaxWidth()) {
                Text("▶ Reference video")
            }
        }
        item {
            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("About PyGym", fontWeight = FontWeight.Bold)
                    Text(
                        "${course.lessons.size} lessons, ${course.projects.size} projects and ${course.totalQuizQuestions} quiz questions, following a 90-day Python for AI plan. " +
                            "Every runnable example's output was produced by actually running it. The Code tab runs real Python 3.13 on your phone, offline.",
                        fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        item { TextButton(onClick = { confirmReset = true }) { Text("Reset progress", color = ErrorRed) } }
    }
    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            title = { Text("Reset all progress?") },
            text = { Text("Completed lessons, quiz scores, solved challenges and your streak will be cleared. Your IDE files are kept.") },
            confirmButton = { TextButton(onClick = { progress.reset(); confirmReset = false }) { Text("Reset", color = ErrorRed) } },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun StatCard(icon: String, value: String, label: String, modifier: Modifier) {
    Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = modifier) {
        Column(Modifier.padding(14.dp)) {
            Text("$icon $value", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text(label, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** One square per day; colour shows how much of that day's lessons are complete. Tap to open the day's first lesson. */
@Composable
private fun DayGrid(course: Course, progress: Progress, nav: Navigator) {
    val byDay = remember(course) { course.lessons.groupBy { it.day } }
    val today = currentDay(course, progress)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        (0 until 9).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                (1..10).forEach { col ->
                    val day = row * 10 + col
                    val lessons = byDay[day].orEmpty()
                    val frac = if (lessons.isEmpty()) 0f else lessons.count { progress.isDone(it.id) } / lessons.size.toFloat()
                    val color = blockColor((day - 1) / 30 + 1)
                    Box(
                        Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(6.dp))
                            .background(if (frac > 0f) color.copy(alpha = 0.25f + 0.75f * frac) else MaterialTheme.colorScheme.surfaceVariant)
                            .clickable(enabled = lessons.isNotEmpty()) { nav.openLesson(lessons.first().id) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("$day", fontSize = 10.sp, fontWeight = if (day == today) FontWeight.Bold else null,
                            color = if (day == today) PyYellow else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
fun QuickQuizScreen(course: Course, progress: Progress, nav: Navigator) {
    var seed by rememberSaveable { mutableStateOf(System.currentTimeMillis()) }
    val items = remember(seed) {
        val pool = course.lessons.filter { progress.isDone(it.id) }.ifEmpty { course.lessons.take(30) }
        val rnd = java.util.Random(seed)
        pool.flatMap { l -> l.quiz.map { QuizItem(it, course.unit(l.unitId)?.title) } }.shuffled(rnd).take(10)
    }
    ScreenScaffold("Quick quiz", nav::back) { padding ->
        LazyColumn(Modifier.fillMaxSize().padding(padding), contentPadding = PaddingValues(16.dp)) {
            item {
                Text(
                    if (course.lessons.any { progress.isDone(it.id) }) "Questions from lessons you've completed." else "Complete some lessons to get questions from what you've studied. Here's a taste of the first units.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(bottom = 12.dp),
                )
                QuizRunner(items, key = "mix-$seed", onFinished = { }, passMessage = "Great recall! 🧠")
                TextButton(onClick = { seed = System.currentTimeMillis() }, modifier = Modifier.padding(top = 12.dp)) { Text("New set of questions") }
            }
        }
    }
}
