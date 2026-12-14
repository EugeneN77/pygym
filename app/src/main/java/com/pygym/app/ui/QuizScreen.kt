package com.pygym.app.ui

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Lesson
import com.pygym.app.data.QuizItem
import com.pygym.app.data.ProgressStore

@Composable
fun QuizScreen(
    lesson: Lesson,
    onAnswer: (key: String, right: Boolean) -> Unit,
    onFinish: (correct: Int, total: Int) -> Int,
    onBackToLesson: () -> Unit,
    onNextLesson: (() -> Unit)?,
) {
    val items = remember(lesson.id) { lesson.quiz.mapIndexed { i, q -> QuizItem(lesson.id, i, q) } }
    QuizFlow(
        key = "lesson-${lesson.id}",
        items = { items },
        passPercent = ProgressStore.PASS_PERCENT,
        passTitle = "Lesson complete!",
        failText = "Review the lesson and try again. You need ${ProgressStore.PASS_PERCENT}% to complete it.",
        onAnswer = onAnswer,
        onFinish = onFinish,
        primaryAction = onNextLesson?.let { "Next lesson →" to it },
        backLabel = "Back to lesson",
        onBack = onBackToLesson,
    )
}

/**
 * A reusable multiple-choice flow used by lesson quizzes, the mistakes review and module exams.
 * [items] is called again for every new attempt, so exams can draw a fresh random set.
 */
@Composable
fun QuizFlow(
    key: String,
    items: () -> List<QuizItem>,
    passPercent: Int,
    passTitle: String,
    failText: String,
    onAnswer: (key: String, right: Boolean) -> Unit,
    onFinish: (correct: Int, total: Int) -> Int,
    primaryAction: Pair<String, () -> Unit>?,
    backLabel: String,
    onBack: () -> Unit,
    showSource: ((QuizItem) -> String)? = null,
) {
    // Shuffle option order per attempt, keep mapping to the original answer index.
    var attempt by rememberSaveable(key) { mutableIntStateOf(0) }
    val questions = remember(key, attempt) { items() }
    val orders = remember(key, attempt) { questions.map { it.question.options.indices.shuffled() } }
    var index by rememberSaveable(key, attempt) { mutableIntStateOf(0) }
    var selected by rememberSaveable(key, attempt, index) { mutableStateOf<Int?>(null) }
    var checked by rememberSaveable(key, attempt, index) { mutableStateOf(false) }
    var correct by rememberSaveable(key, attempt) { mutableIntStateOf(0) }
    var finished by rememberSaveable(key, attempt) { mutableStateOf(false) }
    var earned by rememberSaveable(key, attempt) { mutableIntStateOf(0) }
    val total = questions.size

    if (total == 0) {
        Column(
            Modifier.fillMaxSize().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
        ) {
            Text("✨", fontSize = 64.sp)
            Text("Nothing to review", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text("Questions you get wrong will appear here so you can master them.",
                textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
            Spacer(Modifier.height(24.dp))
            OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) { Text(backLabel) }
        }
        return
    }

    if (finished) {
        val pct = correct * 100 / total
        val passed = pct >= passPercent
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(if (passed) "🎉" else "💪", fontSize = 64.sp)
            Spacer(Modifier.height(12.dp))
            Text(if (passed) passTitle else "Almost there", style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(12.dp))
            ProgressRing(pct / 100f, 120.dp, 10.dp, color = if (passed) Success else MaterialTheme.colorScheme.error) {
                Text("$pct%", fontSize = 28.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(12.dp))
            Text("$correct of $total correct · +$earned XP", style = MaterialTheme.typography.titleMedium)
            if (!passed) Text(failText, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
            Spacer(Modifier.height(24.dp))
            if (passed && primaryAction != null) {
                Button(onClick = primaryAction.second, modifier = Modifier.fillMaxWidth()) { Text(primaryAction.first) }
                Spacer(Modifier.height(8.dp))
            }
            OutlinedButton(onClick = { attempt++ }, modifier = Modifier.fillMaxWidth()) { Text("Try again") }
            Spacer(Modifier.height(8.dp))
            OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) { Text(backLabel) }
        }
        return
    }

    val item = questions[index]
    val q = item.question
    val order = orders[index]
    // When options differ only by surrounding spaces, quote them so the difference is visible.
    val quote = q.options.any { it != it.trim() }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Question ${index + 1} of $total", style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
            Spacer(Modifier.weight(1f))
            Text("✓ $correct", color = Success, fontWeight = FontWeight.Bold)
        }
        LinearProgressIndicator(
            progress = { (index + if (checked) 1 else 0).toFloat() / total },
            modifier = Modifier.fillMaxWidth().height(6.dp), drawStopIndicator = {},
        )
        showSource?.let {
            Text(it(item), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(inline(q.prompt), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        q.code?.let { CodeBlock(it) }
        order.forEachIndexed { pos, original ->
            val isSel = selected == original
            val isAnswer = original == q.answer
            val border = when {
                checked && isAnswer -> BorderStroke(2.dp, Success)
                checked && isSel -> BorderStroke(2.dp, Danger)
                isSel -> BorderStroke(2.dp, MaterialTheme.colorScheme.primary)
                else -> BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            }
            val bg = when {
                checked && isAnswer -> Success.copy(alpha = 0.12f)
                checked && isSel -> Danger.copy(alpha = 0.12f)
                isSel -> MaterialTheme.colorScheme.primary.copy(alpha = 0.08f)
                else -> MaterialTheme.colorScheme.surface
            }
            Card(
                onClick = { if (!checked) selected = original },
                border = border, shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = bg),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${'A' + pos}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Text(inline(if (quote) "`'${q.options[original]}'`" else q.options[original]), modifier = Modifier.weight(1f))
                    if (checked && isAnswer) Text("✓", color = Success, fontWeight = FontWeight.Bold)
                    if (checked && isSel && !isAnswer) Text("✗", color = Danger, fontWeight = FontWeight.Bold)
                }
            }
        }

        if (checked) {
            val right = selected == q.answer
            Card(
                colors = CardDefaults.cardColors(containerColor = (if (right) Success else Danger).copy(alpha = 0.1f)),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(14.dp)) {
                    Text(if (right) "Correct!" else "Not quite", fontWeight = FontWeight.Bold,
                        color = if (right) Success else Danger)
                    if (q.explanation.isNotBlank()) Text(inline(q.explanation), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        Spacer(Modifier.height(4.dp))
        Button(
            onClick = {
                if (!checked) {
                    checked = true
                    val right = selected == q.answer
                    if (right) correct++
                    onAnswer(item.key, right)
                } else if (index + 1 < total) {
                    index++
                } else {
                    earned = onFinish(correct, total)
                    finished = true
                }
            },
            enabled = selected != null,
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            Text(
                when {
                    !checked -> "Check answer"
                    index + 1 < total -> "Next question"
                    else -> "See results"
                },
                fontSize = 16.sp,
            )
        }
        Spacer(Modifier.height(24.dp))
    }
}

