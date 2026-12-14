package com.pygym.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Course
import com.pygym.app.data.Lesson
import com.pygym.app.data.Progress

@Composable
fun LessonScreen(
    lesson: Lesson,
    course: Course,
    progress: Progress,
    onOpened: () -> Unit,
    onQuiz: () -> Unit,
    onLesson: (Int) -> Unit,
    onTryIt: (String) -> Unit = {},
) {
    LaunchedEffect(lesson.id) { onOpened() }
    val scroll = rememberScrollState()
    LaunchedEffect(lesson.id) { scroll.scrollTo(0) }
    val module = course.module(lesson.moduleId)
    Column(
        Modifier
            .fillMaxSize()
            .testTag("lessonScroll")
            .verticalScroll(scroll)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("LESSON ${lesson.number} OF ${course.lessons.size}", fontSize = 11.sp, fontWeight = FontWeight.Bold,
                letterSpacing = 1.sp, color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(8.dp))
            LevelChip(lesson.level)
            Spacer(Modifier.weight(1f))
            if (progress.isDone(lesson.id)) Text("✓ Completed", color = Success, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }
        Text(lesson.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        if (module != null) {
            Text(module.title, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
            shape = RoundedCornerShape(12.dp)
        ) {
            Text("💡 " + lesson.summary, Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium)
        }

        MarkdownText(lesson.body)

        if (lesson.examples.isNotEmpty()) {
            HorizontalDivider(Modifier.padding(vertical = 4.dp))
            Text("Examples", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            lesson.examples.forEachIndexed { i, ex ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${i + 1}. ${ex.title}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    CodeBlock(ex.code, label = "PYTHON")
                    OutputBlock(ex.output)
                    if (ex.runnable) {
                        TextButton(onClick = { onTryIt(ex.code) }) { Text("▶  Try it in the Playground") }
                    }
                }
            }
        }

        HorizontalDivider(Modifier.padding(vertical = 4.dp))
        Card(shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("🧠 Practice quiz", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                val best = progress.bestScores[lesson.id]
                Text(
                    "${lesson.quiz.size} questions · score 60% or more to complete this lesson" +
                        (best?.let { "\nBest score: $it%" } ?: ""),
                    style = MaterialTheme.typography.bodyMedium,
                )
                Button(onClick = onQuiz, modifier = Modifier.fillMaxWidth()) {
                    Text(if (best == null) "Start quiz" else "Retake quiz")
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val prev = course.previous(lesson.id)
            val next = course.next(lesson.id)
            OutlinedButton(onClick = { prev?.let { onLesson(it.id) } }, enabled = prev != null, modifier = Modifier.weight(1f)) {
                Text("← Previous")
            }
            OutlinedButton(onClick = { next?.let { onLesson(it.id) } }, enabled = next != null, modifier = Modifier.weight(1f)) {
                Text("Next →")
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}
