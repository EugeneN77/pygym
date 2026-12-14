package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Challenge
import com.pygym.app.data.Course
import com.pygym.app.data.GradeResult
import com.pygym.app.data.Progress
import com.pygym.app.data.ProgressStore
import kotlinx.coroutines.launch

@Composable
fun PracticeScreen(
    course: Course,
    progress: Progress,
    onReview: () -> Unit,
    onExam: (moduleId: Int) -> Unit,
    onChallenge: (id: Int) -> Unit,
) {
    LazyColumn(
        Modifier.fillMaxSize().testTag("practiceList"),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            val n = progress.missed.count { it in course.items }
            Card(
                onClick = onReview,
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("🔁", fontSize = 32.sp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Review your mistakes", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        Text(
                            if (n == 0) "No mistakes to review — great work!"
                            else "$n question${if (n == 1) "" else "s"} to master. Answer right to clear them.",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    if (n > 0) Text("$n", color = onLevelColor(), fontWeight = FontWeight.Bold,
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(Danger).padding(horizontal = 10.dp, vertical = 4.dp))
                }
            }
        }

        item { SectionTitle("Coding challenges", "${progress.solvedChallenges.size}/${course.challenges.size} solved") }
        items(course.challenges, key = { "c${it.id}" }) { c ->
            val solved = c.id in progress.solvedChallenges
            Card(onClick = { onChallenge(c.id) }, modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (solved) "✅" else "🧩", fontSize = 22.sp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(c.title, fontWeight = FontWeight.SemiBold)
                        Text("Module ${c.moduleId} · ${course.module(c.moduleId)?.title.orEmpty()}",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Text(if (solved) "Solved" else "+${ProgressStore.CHALLENGE_XP} XP",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (solved) Success else MaterialTheme.colorScheme.primary)
                }
            }
        }

        item { SectionTitle("Module exams", "${course.modules.count { progress.examPassed(it.id) }}/${course.modules.size} passed") }
        items(course.modules, key = { "m${it.id}" }) { m ->
            val best = progress.examScores[m.id]
            val passed = progress.examPassed(m.id)
            Card(onClick = { onExam(m.id) }, modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (passed) "🏅" else "📝", fontSize = 22.sp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("${m.id}. ${m.title}", fontWeight = FontWeight.SemiBold)
                        Text("${ProgressStore.EXAM_SIZE} random questions · pass at ${ProgressStore.EXAM_PASS_PERCENT}%",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Text(best?.let { "Best $it%" } ?: "Not taken", style = MaterialTheme.typography.labelMedium,
                        color = if (passed) Success else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        item { Spacer(Modifier.height(16.dp)) }
    }
}

@Composable
private fun SectionTitle(title: String, trailing: String) {
    Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.Bottom) {
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        Text(trailing, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
fun ChallengeScreen(
    challenge: Challenge,
    solved: Boolean,
    onGrade: suspend (code: String) -> GradeResult,
    onSolved: () -> Int,
    onNext: (() -> Unit)?,
) {
    var value by remember(challenge.id) { mutableStateOf(TextFieldValue(challenge.starter)) }
    var result by remember(challenge.id) { mutableStateOf<GradeResult?>(null) }
    var running by remember { mutableStateOf(false) }
    var attempts by rememberSaveable(challenge.id) { mutableIntStateOf(0) }
    var showHint by rememberSaveable(challenge.id) { mutableStateOf(false) }
    var showSolution by rememberSaveable(challenge.id) { mutableStateOf(false) }
    var earned by rememberSaveable(challenge.id) { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()

    Column(
        Modifier.fillMaxSize().verticalScroll(scroll).padding(12.dp).testTag("challengeScroll"),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(challenge.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f))
            if (solved) Text("✅ Solved", color = Success, fontWeight = FontWeight.Bold)
        }
        MarkdownText(challenge.prompt)

        CodeEditor(value, { value = it }, minHeight = 200.dp)

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    running = true
                    scope.launch {
                        val r = onGrade(value.text)
                        result = r
                        attempts++
                        if (r.passed) earned = onSolved()
                        running = false
                        scroll.animateScrollTo(scroll.maxValue)
                    }
                },
                enabled = !running,
                modifier = Modifier.height(48.dp),
            ) {
                if (running) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                else Text("▶")
                Spacer(Modifier.width(6.dp))
                Text(if (running) "Checking…" else "Run tests")
            }
            TextButton(onClick = { showHint = !showHint }) { Text(if (showHint) "Hide hint" else "Hint") }
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { value = TextFieldValue(challenge.starter); result = null }) { Text("Reset") }
        }

        if (showHint) {
            Card(colors = CardDefaults.cardColors(containerColor = PyYellow.copy(alpha = 0.18f)), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text("💡 Hint", fontWeight = FontWeight.Bold)
                    Text(inline(challenge.hint))
                }
            }
        }

        result?.let { r -> TestReport(r, earned) }

        // Show the reference solution only after a real attempt, to keep the challenge meaningful.
        if (attempts >= 2 || solved || result?.passed == true) {
            OutlinedButton(onClick = { showSolution = !showSolution }, modifier = Modifier.fillMaxWidth()) {
                Text(if (showSolution) "Hide solution" else "Show a model solution")
            }
            if (showSolution) CodeBlock(challenge.solution.trimEnd())
        } else {
            Text("The model solution unlocks after two attempts.", style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (result?.passed == true && onNext != null) {
            Button(onClick = onNext, modifier = Modifier.fillMaxWidth()) { Text("Next challenge →") }
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun TestReport(r: GradeResult, earned: Int) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0xFF0D1117)).padding(12.dp)
            .testTag("testReport"),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            if (r.passed) "ALL ${r.tests.size} TESTS PASSED" + (if (earned > 0) " · +$earned XP" else "")
            else "${r.passedCount}/${r.tests.size} TESTS PASSED",
            color = if (r.passed) Color(0xFF4FD1A8) else Color(0xFFFF9A5C),
            fontSize = 12.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold,
        )
        r.tests.forEach { t ->
            Row {
                Text(if (t.passed) "✓ " else "✗ ", color = if (t.passed) Color(0xFF4FD1A8) else Color(0xFFFF9A5C),
                    fontFamily = FontFamily.Monospace, fontSize = 13.sp)
                Column {
                    Text(t.label, color = Color(0xFFC9D1D9), fontFamily = FontFamily.Monospace, fontSize = 13.sp)
                    if (!t.passed && t.detail.isNotBlank()) {
                        Text(t.detail, color = Color(0xFF8B949E), fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                    }
                }
            }
        }
        if (r.output.isNotBlank()) {
            Text("OUTPUT", color = Color(0xFF8B949E), fontSize = 11.sp, fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp))
            Text(r.output.trimEnd(), color = Color(0xFFC9D1D9), fontFamily = FontFamily.Monospace, fontSize = 13.sp,
                softWrap = false, modifier = Modifier.horizontalScroll(rememberScrollState()))
        }
    }
}
