package com.pygym.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SmartDisplay
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import com.pygym.app.AppViewModel
import com.pygym.app.data.Curriculum
import com.pygym.app.data.Day
import com.pygym.app.data.RunResult
import com.pygym.app.ui.theme.Danger
import com.pygym.app.ui.theme.Success

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LessonScreen(vm: AppViewModel, c: Curriculum, dayNumber: Int, startTab: Int) {
    val day = c.day(dayNumber) ?: return
    var tab by rememberSaveable(dayNumber) { mutableIntStateOf(startTab) }
    val done = vm.progress.isComplete(day.day)
    ScreenScaffold(
        "Day ${day.day}: ${day.title}",
        navigationIcon = { IconButton(onClick = { vm.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
        actions = {
            IconButton(onClick = { vm.setComplete(day.day, !done) }) {
                Icon(
                    Icons.Filled.CheckCircle,
                    if (done) "Mark not complete" else "Mark complete",
                    tint = if (done) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.outline,
                )
            }
        },
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().navigationBarsPadding().imePadding()) {
            PrimaryTabRow(selectedTabIndex = tab) {
                listOf("Learn", "Quiz", "Practice").forEachIndexed { i, label ->
                    Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label) })
                }
            }
            when (tab) {
                0 -> LearnTab(vm, c, day) { tab = 1 }
                1 -> QuizTab(vm, day) { tab = 2 }
                else -> PracticeTab(vm, c, day)
            }
        }
    }
}

// --------------------------------------------------------------------- Learn

@Composable
private fun LearnTab(vm: AppViewModel, c: Curriculum, day: Day, onNext: () -> Unit) {
    val uri = LocalUriHandler.current
    val block = c.block(day.block)
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            "Block ${block.id}: ${block.title} · ≈ ${day.minutes} min",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.primary,
        )
        Text(day.summary, style = MaterialTheme.typography.titleMedium)
        MarkdownText(day.learn)

        day.examples.forEach { ex ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(ex.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f))
                    if (ex.runnable) {
                        AssistChip(
                            onClick = { vm.tryInPlayground(ex.code, ex.stdin) },
                            label = { Text("Try it") },
                            leadingIcon = { Icon(Icons.Filled.PlayArrow, null, Modifier.size(18.dp)) },
                        )
                    } else {
                        AssistChip(
                            onClick = {},
                            label = { Text("Run on your computer") },
                            leadingIcon = { Icon(Icons.Filled.Computer, null, Modifier.size(18.dp)) },
                        )
                    }
                }
                CodeBlock(ex.code)
                if (ex.runnable && ex.output.isNotEmpty()) {
                    OutputPanel(RunResult(output = ex.output), running = false, showMeta = false)
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Key points", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                day.keyPoints.forEach { MarkdownText("- $it") }
            }
        }
        TextButton(onClick = { uri.openUri(videoLink(c, block)) }) {
            Icon(Icons.Filled.SmartDisplay, null)
            Spacer(Modifier.width(6.dp))
            Text("Video overview of this block (${block.videoTime})")
        }
        Button(onClick = onNext, modifier = Modifier.fillMaxWidth()) {
            Text("Take the quiz")
            Spacer(Modifier.width(6.dp))
            Icon(Icons.AutoMirrored.Filled.ArrowForward, null)
        }
        Spacer(Modifier.size(12.dp))
    }
}

// --------------------------------------------------------------------- Quiz

@Composable
private fun QuizTab(vm: AppViewModel, day: Day, onNext: () -> Unit) {
    val answers = vm.progress.quizAnswers[day.day] ?: List(day.quiz.size) { -1 }
    val finished = answers.none { it < 0 }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        day.quiz.forEachIndexed { qi, q ->
            val chosen = answers.getOrElse(qi) { -1 }
            OutlinedCard {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Question ${qi + 1} of ${day.quiz.size}", style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary)
                    MarkdownText(q.q)
                    q.options.forEachIndexed { oi, option ->
                        val isAnswer = oi == q.answer
                        val border = when {
                            chosen < 0 -> MaterialTheme.colorScheme.outlineVariant
                            isAnswer -> Success
                            oi == chosen -> Danger
                            else -> MaterialTheme.colorScheme.outlineVariant
                        }
                        OutlinedCard(
                            border = BorderStroke(if (chosen >= 0 && (isAnswer || oi == chosen)) 2.dp else 1.dp, border),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth().clickable(enabled = chosen < 0) {
                                vm.answerQuiz(day, qi, oi)
                            },
                        ) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(('A' + oi).toString(), fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary, modifier = Modifier.width(24.dp))
                                MarkdownText(option, Modifier.weight(1f))
                                if (chosen >= 0 && isAnswer) Text("✓", color = Success, fontWeight = FontWeight.Bold)
                                if (chosen >= 0 && oi == chosen && !isAnswer) Text("✗", color = Danger, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    if (chosen >= 0) {
                        Text(
                            (if (chosen == q.answer) "Correct! " else "Not quite. ") + q.explain,
                            style = MaterialTheme.typography.bodyMedium,
                            color = if (chosen == q.answer) Success else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }
            }
        }
        if (finished) {
            val score = vm.progress.quizScore(day)
            Text(
                "Score: ${score?.first}/${score?.second}",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.align(Alignment.CenterHorizontally),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { vm.retakeQuiz(day) }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Filled.Refresh, null); Spacer(Modifier.width(6.dp)); Text("Retake")
                }
                Button(onClick = onNext, modifier = Modifier.weight(1f)) {
                    Text("Practice"); Spacer(Modifier.width(6.dp)); Icon(Icons.AutoMirrored.Filled.ArrowForward, null)
                }
            }
        }
        Spacer(Modifier.size(12.dp))
    }
}

// --------------------------------------------------------------------- Practice

@Composable
private fun PracticeTab(vm: AppViewModel, c: Curriculum, day: Day) {
    val task = day.task
    var value by remember(day.day) { mutableStateOf(TextFieldValue(vm.loadDraft(day.day) ?: task.starter)) }
    var stdin by remember(day.day) { mutableStateOf(task.stdin) }
    var result by remember(day.day) { mutableStateOf<RunResult?>(null) }
    var showHint by remember(day.day) { mutableStateOf(false) }
    var showSolution by remember(day.day) { mutableStateOf(false) }
    val passed = day.day in vm.progress.taskPassed
    val complete = vm.progress.isComplete(day.day)

    LaunchedEffect(value.text) { vm.saveDraft(day.day, value.text) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Card {
            Column(Modifier.padding(14.dp)) {
                Text("Exercise", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                MarkdownText(task.prompt)
                if (passed) Text("✓ You've solved this one", color = Success, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 6.dp))
            }
        }
        CodeEditor(value, onValueChange = { value = it })
        if (task.stdin.isNotEmpty() || "input(" in value.text) StdinField(stdin, { stdin = it })
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { vm.runTask(day, value.text, stdin) { result = it } },
                enabled = !vm.running,
                modifier = Modifier.weight(1f),
            ) {
                Icon(Icons.Filled.PlayArrow, null)
                Spacer(Modifier.width(6.dp))
                Text(if (vm.running) "Running…" else if (task.check.isNotEmpty()) "Run & check" else "Run")
            }
            OutlinedButton(onClick = { value = TextFieldValue(task.starter); result = null }) {
                Icon(Icons.Filled.Refresh, "Reset to starter code")
            }
        }
        OutputPanel(result, vm.running)

        if (result?.passed == true && complete) {
            Card(colors = CardDefaults.cardColors(containerColor = Success.copy(alpha = 0.15f))) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("🎉 Day ${day.day} complete!", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    if (day.day < 90) {
                        val next = c.day(day.day + 1)!!
                        Button(onClick = { vm.back(); vm.openLesson(next.day) }) {
                            Text("Next: Day ${next.day}: ${next.title}")
                        }
                    } else {
                        Text("You finished all 90 days. Now ship your RAG assistant!")
                    }
                }
            }
        } else if (result?.passed == true) {
            Text("Exercise passed! Finish the quiz to complete the day.", color = Success)
        }

        if (task.hint.isNotEmpty()) {
            FilledTonalButton(onClick = { showHint = !showHint }) {
                Icon(Icons.Filled.Lightbulb, null); Spacer(Modifier.width(6.dp))
                Text(if (showHint) "Hide hint" else "Show hint")
            }
            if (showHint) MarkdownText(task.hint, Modifier.padding(horizontal = 4.dp))
        }
        TextButton(onClick = { showSolution = !showSolution }) {
            Text(if (showSolution) "Hide solution" else "Stuck? Show the solution")
        }
        if (showSolution) {
            CodeBlock(task.solution)
            OutlinedButton(onClick = { value = TextFieldValue(task.solution) }) { Text("Load solution into editor") }
        }
        Spacer(Modifier.size(24.dp))
    }
}
