package com.pygym.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Block
import com.pygym.app.data.Curriculum
import com.pygym.app.data.Lesson
import com.pygym.app.data.Progress
import kotlin.random.Random

private fun mmss(seconds: Int) = "%d:%02d".format(seconds / 60, seconds % 60)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AppScaffold(
    title: String,
    onBack: (() -> Unit)?,
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
            )
        },
        content = content,
    )
}

// ---------------------------------------------------------------- Home

@Composable
fun HomeScreen(
    curriculum: Curriculum,
    progress: Progress,
    openBlock: (Int) -> Unit,
    openLesson: (String) -> Unit,
    openQuizMix: () -> Unit,
    openUrl: (String) -> Unit,
) {
    val lessons = curriculum.lessons
    val done = lessons.count { progress.isDone(it.id) }
    val next = lessons.firstOrNull { !progress.isDone(it.id) }
    var confirmReset by remember { mutableStateOf(false) }

    AppScaffold(title = "PyGym", onBack = null) { pad ->
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = pad.calculateTopPadding(), bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary)) {
                    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("90 Days of Python for AI", color = Color.White, style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            val streak = progress.streak()
                            if (streak > 0) Pill("🔥 $streak day${if (streak == 1) "" else "s"}", PyYellow)
                        }
                        Text(
                            if (next == null) "All 90 days complete. You did it! 🎓"
                            else "Up next: Day ${next.startDay} · ${next.title}",
                            color = Color.White.copy(alpha = 0.9f),
                        )
                        LinearProgressIndicator(
                            progress = { done / lessons.size.toFloat() },
                            color = PyYellow, trackColor = Color.White.copy(alpha = 0.25f),
                            modifier = Modifier.fillMaxWidth().height(8.dp),
                        )
                        Text("$done of ${lessons.size} lessons complete", color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
                        if (next != null) {
                            Button(
                                onClick = { openLesson(next.id) },
                                colors = ButtonDefaults.buttonColors(containerColor = PyYellow, contentColor = Color(0xFF1E1E1E)),
                            ) { Text(if (done == 0) "Start Day 1" else "Continue", fontWeight = FontWeight.Bold) }
                        }
                    }
                }
            }
            items(curriculum.blocks, key = { it.id }) { block -> BlockCard(block, progress) { openBlock(block.id) } }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = openQuizMix, modifier = Modifier.weight(1f)) { Text("🎯 Quick quiz") }
                    OutlinedButton(onClick = { openUrl(curriculum.videoUrl) }, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Filled.PlayArrow, null, Modifier.size(18.dp)); Text(" Roadmap video")
                    }
                }
            }
            item {
                Text(
                    "Tip: practice the Block 1 examples in a browser notebook like Google Colab – no install needed.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp,
                )
                TextButton(onClick = { openUrl("https://colab.research.google.com/#create=true") }) { Text("Open a Colab notebook") }
                TextButton(onClick = { confirmReset = true }) { Text("Reset progress", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
    }

    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            title = { Text("Reset progress?") },
            text = { Text("This clears completed lessons, quiz scores and your streak.") },
            confirmButton = { TextButton(onClick = { progress.reset(); confirmReset = false }) { Text("Reset", color = ErrorRed) } },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text("Cancel") } },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BlockCard(block: Block, progress: Progress, onClick: () -> Unit) {
    val done = block.lessons.count { progress.isDone(it.id) }
    val accent = listOf(PyBlue, PyYellow, Success)[(block.id - 1) % 3]
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = accent.copy(alpha = 0.18f), modifier = Modifier.size(40.dp)) {
                    Box(contentAlignment = Alignment.Center) { Text("${block.id}", color = accent, fontWeight = FontWeight.Bold, fontSize = 18.sp) }
                }
                Column(Modifier.padding(start = 12.dp).weight(1f)) {
                    Text("Block ${block.id} · Days ${block.startDay}–${block.endDay}", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                    Text(block.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                }
                if (done == block.lessons.size) Icon(Icons.Filled.CheckCircle, "Complete", tint = Success)
            }
            Text(block.focus, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            LinearProgressIndicator(progress = { done / block.lessons.size.toFloat() }, color = accent, modifier = Modifier.fillMaxWidth())
            Text("$done / ${block.lessons.size} lessons", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

// ---------------------------------------------------------------- Block

@Composable
fun BlockScreen(
    curriculum: Curriculum,
    block: Block,
    progress: Progress,
    onBack: () -> Unit,
    openLesson: (String) -> Unit,
    openUrl: (String) -> Unit,
) {
    AppScaffold(title = "Block ${block.id}: ${block.title}", onBack = onBack) { pad ->
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = pad.calculateTopPadding(), bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Pill("Days ${block.startDay}–${block.endDay}")
                    Text(block.focus, style = MaterialTheme.typography.bodyLarge)
                    OutlinedButton(onClick = { openUrl(curriculum.videoAt(block.videoStart)) }) {
                        Icon(Icons.Filled.PlayArrow, null, Modifier.size(18.dp))
                        Text(" Watch this block in the video (${mmss(block.videoStart)} – ${mmss(block.videoEnd)})")
                    }
                }
            }
            item { InfoCard("Key topics", block.topics.joinToString("\n") { "- $it" }) }
            block.project?.let { item { InfoCard("🛠 Project", it) } }
            item { InfoCard("🏁 Day ${block.endDay} outcome", block.outcome) }
            item { InfoCard("⏭ Skip for now", block.skip) }
            item { SectionTitle("Lessons", Modifier.padding(top = 8.dp)) }
            items(block.lessons, key = { it.id }) { lesson ->
                LessonRow(lesson, progress.isDone(lesson.id), progress.quizScores[lesson.id]) { openLesson(lesson.id) }
            }
        }
    }
}

@Composable
private fun InfoCard(title: String, body: String) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh)) {
        Column(Modifier.padding(16.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionTitle(title)
            RichText(body)
        }
    }
}

@Composable
private fun LessonRow(lesson: Lesson, done: Boolean, score: Int?, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(lesson.daysLabel, fontSize = 12.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                Text(lesson.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(lesson.goal, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (score != null) Text("Best quiz: $score/${lesson.quiz.size}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (done) Icon(Icons.Filled.CheckCircle, "Done", tint = Success, modifier = Modifier.padding(start = 8.dp))
        }
    }
}

// ---------------------------------------------------------------- Lesson

private val tabs = listOf("Learn", "Examples", "Practice", "Quiz")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LessonScreen(
    curriculum: Curriculum,
    lesson: Lesson,
    progress: Progress,
    onBack: () -> Unit,
    openLesson: (String) -> Unit,
    openUrl: (String) -> Unit,
) {
    var tab by rememberSaveable(lesson.id) { mutableIntStateOf(0) }
    val all = curriculum.lessons
    val idx = all.indexOfFirst { it.id == lesson.id }
    val prev = all.getOrNull(idx - 1)
    val next = all.getOrNull(idx + 1)
    val block = curriculum.blockOf(lesson)

    AppScaffold(title = lesson.title, onBack = onBack) { pad ->
        Column(Modifier.padding(top = pad.calculateTopPadding()).fillMaxSize()) {
            PrimaryScrollableTabRow(selectedTabIndex = tab, edgePadding = 8.dp, containerColor = MaterialTheme.colorScheme.background) {
                tabs.forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t) }) }
            }
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                when (tab) {
                    0 -> LearnTab(lesson, block)
                    1 -> ExamplesTab(lesson)
                    2 -> PracticeTab(lesson)
                    3 -> QuizRunner(
                        items = lesson.quiz.map { QuizItem(it) },
                        key = lesson.id,
                        onFinished = { correct ->
                            progress.recordQuiz(lesson.id, correct)
                            if (correct >= (lesson.quiz.size * 2 + 2) / 3) progress.setDone(lesson.id, true)
                        },
                    )
                }

                Spacer(Modifier.height(8.dp))
                val done = progress.isDone(lesson.id)
                if (tab != 3) {
                    if (tab < 3) {
                        Button(onClick = { tab++ }, modifier = Modifier.fillMaxWidth()) { Text("Next: ${tabs[tab + 1]}") }
                    }
                }
                OutlinedButton(onClick = { progress.setDone(lesson.id, !done) }, modifier = Modifier.fillMaxWidth()) {
                    Text(if (done) "✓ Completed – tap to undo" else "Mark lesson complete")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (prev != null) TextButton(onClick = { openLesson(prev.id) }, modifier = Modifier.weight(1f)) { Text("← Day ${prev.startDay}", maxLines = 1) }
                    else Spacer(Modifier.weight(1f))
                    if (next != null) TextButton(onClick = { openLesson(next.id) }, modifier = Modifier.weight(1f)) { Text("Day ${next.startDay} →", maxLines = 1) }
                    else Spacer(Modifier.weight(1f))
                }
                TextButton(onClick = { openUrl(curriculum.videoAt(block.videoStart)) }) {
                    Text("▶ Related video segment (${mmss(block.videoStart)})")
                }
            }
        }
    }
}

@Composable
private fun LearnTab(lesson: Lesson, block: Block) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Pill(lesson.daysLabel)
        Pill("Block ${block.id}", PyYellow)
    }
    Text(lesson.goal, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    lesson.sections.forEach { s ->
        SectionTitle(s.heading)
        RichText(s.body)
    }
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))) {
        Column(Modifier.padding(16.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle("🔑 Key points")
            RichText(lesson.keyPoints.joinToString("\n") { "- $it" })
        }
    }
}

@Composable
private fun ExamplesTab(lesson: Lesson) {
    Text(
        "Type these out yourself rather than copy-pasting – it builds muscle memory. Examples that call an API need your own key.",
        color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp,
    )
    lesson.examples.forEachIndexed { i, ex ->
        SectionTitle("${i + 1}. ${ex.title}")
        val label = when {
            ex.code.trimStart().startsWith("[") -> "toml"
            ex.code.lines().any { it.startsWith("uv ") || it.startsWith("git ") || it.startsWith("docker ") || it.startsWith("curl ") } -> "shell"
            ex.code.trimStart().startsWith("FROM ") -> "dockerfile"
            ex.code.trimStart().startsWith("# .github") -> "yaml"
            else -> "python"
        }
        CodeBlock(ex.code, label = label)
        if (ex.output.isNotBlank()) OutputBlock(ex.output, ex.verified)
    }
}

@Composable
private fun PracticeTab(lesson: Lesson) {
    var showHint by rememberSaveable(lesson.id) { mutableStateOf(false) }
    var showSolution by rememberSaveable(lesson.id) { mutableStateOf(false) }
    SectionTitle("🏋️ Exercise")
    RichText(lesson.exercise.prompt)
    Text(
        "Write your answer in Colab or your editor, run it, then compare.",
        color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedButton(onClick = { showHint = !showHint }) { Text(if (showHint) "Hide hint" else "💡 Hint") }
        OutlinedButton(onClick = { showSolution = !showSolution }) { Text(if (showSolution) "Hide solution" else "Show solution") }
    }
    if (showHint) {
        Surface(color = PyYellow.copy(alpha = 0.12f), shape = RoundedCornerShape(12.dp)) {
            RichText(lesson.exercise.hint, Modifier.padding(14.dp).fillMaxWidth())
        }
    }
    if (showSolution) {
        val sol = lesson.exercise.solution
        CodeBlock(sol, label = if (sol.lines().any { it.startsWith("git ") || it.startsWith("uv ") || it.startsWith("docker ") }) "shell" else "python")
    }
}

// ---------------------------------------------------------------- Quiz mix

@Composable
fun QuizMixScreen(curriculum: Curriculum, progress: Progress, onBack: () -> Unit) {
    val seed = rememberSaveable { Random.nextLong() }
    val items = remember(seed) {
        val pool = curriculum.lessons.filter { progress.isDone(it.id) }.ifEmpty { curriculum.blocks.first().lessons }
        pool.flatMap { l -> l.quiz.map { QuizItem(it, "Day ${l.startDay}") } }.shuffled(Random(seed)).take(10)
    }
    AppScaffold(title = "Quick quiz", onBack = onBack) { pad ->
        Column(
            Modifier.padding(top = pad.calculateTopPadding()).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                if (progress.completed.isEmpty()) "Questions from Block 1 – complete lessons to unlock more."
                else "10 random questions from the lessons you've completed.",
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            QuizRunner(items, key = "mix-$seed", onFinished = {}, passMessage = "Great recall! Keep the streak going.")
        }
    }
}
