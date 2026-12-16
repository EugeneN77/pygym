package com.pygym.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Challenge
import com.pygym.app.data.ContentBlock
import com.pygym.app.data.Course
import com.pygym.app.data.Lesson
import com.pygym.app.data.Progress
import com.pygym.app.data.Question
import com.pygym.app.python.PythonRunner
import java.io.File

@Composable
fun LessonScreen(course: Course, lesson: Lesson, progress: Progress, nav: Navigator) {
    val unit = course.unit(lesson.unitId)!!
    val block = course.blockOf(lesson)
    val listState = rememberLazyListState()
    ScreenScaffold(title = unit.title, onBack = nav::back) { padding ->
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp, 4.dp, 16.dp, 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "header") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Pill("Day ${lesson.day}")
                        Pill("Block ${block.id}", PyYellow)
                        if (progress.isDone(lesson.id)) Pill("✓ Done", Success)
                    }
                    Text(lesson.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                }
            }
            contentItems(lesson.id, lesson.blocks, nav)
            lesson.challenge?.let { c ->
                item(key = "challenge") { ChallengeCard(lesson.id, c, progress, nav) }
            }
            if (lesson.quiz.isNotEmpty()) {
                item(key = "quiz") {
                    QuizCard(lesson.id, lesson.quiz, onFinished = { correct ->
                        progress.recordQuiz(lesson.id, correct)
                        if (correct >= passThreshold(lesson.quiz.size)) progress.setDone(lesson.id, true)
                    })
                }
            }
            item(key = "footer") { LessonFooter(course, lesson, progress, nav) }
        }
    }
}

fun passThreshold(n: Int) = (n * 2 + 2) / 3

/** Renders lesson/step content blocks; Python examples get Run and Edit buttons. */
fun LazyListScope.contentItems(ownerId: String, blocks: List<ContentBlock>, nav: Navigator) {
    itemsIndexed(blocks, key = { i, _ -> "$ownerId/b$i" }) { i, block ->
        when (block) {
            is ContentBlock.Text -> RichText(block.text)
            is ContentBlock.Tip -> TipCard(block.kind, block.text)
            is ContentBlock.Code -> RunnableCode("$ownerId#$i", block, nav)
        }
    }
}

@Composable
fun RunnableCode(runId: String, block: ContentBlock.Code, nav: Navigator) {
    val context = LocalContext.current
    val session = PythonRunner.current?.takeIf { it.owner == runId }
    var showConsole by remember(runId) { mutableStateOf(true) }
    val isPython = block.lang == "python"
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CodeBlock(
            code = block.code,
            label = if (isPython) "python" else block.lang,
            note = when {
                isPython && block.mode == "static" -> "run on your computer (needs packages or internet)"
                isPython && block.mode == "noverify" -> "output varies"
                else -> null
            },
            onRun = if (block.runnable) ({
                showConsole = true
                PythonRunner.run(context, runId, block.code, sandboxDir(context))
                Unit
            }) else null,
            onEdit = if (isPython) ({ nav.editInIde(runId, block.code) }) else null,
        )
        if (session != null && showConsole) {
            ConsoleView(session, onClose = { showConsole = false })
        } else if (block.output.isNotBlank()) {
            OutputBlock(block.output, title = "OUTPUT")
        }
    }
}

fun sandboxDir(context: android.content.Context) = File(context.filesDir, "sandbox").apply { mkdirs() }

@Composable
fun ChallengeCard(id: String, challenge: Challenge, progress: Progress, nav: Navigator) {
    val context = LocalContext.current
    var showSolution by rememberSaveable(id) { mutableStateOf(false) }
    val solved = progress.isSolved(id)
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("🎯 Try it", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (solved) Pill("✓ Solved", Success)
            }
            RichText(challenge.prompt)
            if (challenge.starter.isNotBlank()) CodeBlock(challenge.starter, label = "starter code")
            if (challenge.expect.isNotBlank()) OutputBlock(challenge.expect)
            Button(
                onClick = { nav.openChallenge(id, challenge.starter) },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = Success),
            ) { Text(if (challenge.expect.isNotBlank()) "Solve in the IDE (auto-checked)" else "Open in the IDE") }
            TextButton(onClick = { showSolution = !showSolution }) { Text(if (showSolution) "Hide solution" else "Show solution") }
            AnimatedVisibility(showSolution) {
                val runId = "$id#solution"
                val session = PythonRunner.current?.takeIf { it.owner == runId }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    CodeBlock(challenge.solution, label = "solution", onRun = {
                        PythonRunner.run(context, runId, challenge.solution, sandboxDir(context))
                    })
                    if (session != null) ConsoleView(session)
                }
            }
        }
    }
}

@Composable
fun QuizCard(key: String, quiz: List<Question>, onFinished: (Int) -> Unit) {
    var started by rememberSaveable(key) { mutableStateOf(false) }
    Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("✅ Check your understanding", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (!started) {
                Text("${quiz.size} quick questions. Get ${passThreshold(quiz.size)} right to complete the lesson.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = { started = true }, modifier = Modifier.fillMaxWidth()) { Text("Start quiz") }
            } else {
                QuizRunner(quiz.map { QuizItem(it) }, key = key, onFinished = onFinished)
            }
        }
    }
}

@Composable
private fun LessonFooter(course: Course, lesson: Lesson, progress: Progress, nav: Navigator) {
    val done = progress.isDone(lesson.id)
    val prev = course.previous(lesson)
    val next = course.next(lesson)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 8.dp)) {
        if (done) {
            OutlinedButton(onClick = { progress.setDone(lesson.id, false) }, modifier = Modifier.fillMaxWidth()) { Text("✓ Completed · tap to undo") }
        } else {
            Button(onClick = { progress.setDone(lesson.id, true); next?.let { nav.openLesson(it.id) } }, modifier = Modifier.fillMaxWidth()) {
                Text(if (next != null) "Mark complete & continue →" else "Mark complete 🎉")
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            if (prev != null) TextButton(onClick = { nav.openLesson(prev.id) }) { Text("← ${prev.title.take(24)}", fontSize = 13.sp) } else Spacer(Modifier)
            if (next != null) TextButton(onClick = { nav.openLesson(next.id) }) { Text("${next.title.take(24)} →", fontSize = 13.sp) }
        }
    }
}
