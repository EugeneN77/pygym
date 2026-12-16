package com.pygym.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.pygym.app.data.Question

data class QuizItem(val question: Question, val source: String? = null)

/**
 * One-question-at-a-time quiz with instant feedback and explanations.
 * [onFinished] is called once with the number of correct answers.
 */
@Composable
fun QuizRunner(
    items: List<QuizItem>,
    key: String,
    onFinished: (correct: Int) -> Unit,
    passMessage: String = "Lesson marked complete ✓",
    passThreshold: Int = (items.size * 2 + 2) / 3,
) {
    var index by rememberSaveable(key) { mutableIntStateOf(0) }
    var selected by rememberSaveable(key) { mutableStateOf<Int?>(null) }
    var correct by rememberSaveable(key) { mutableIntStateOf(0) }
    var finished by rememberSaveable(key) { mutableStateOf(false) }

    if (finished) {
        val passed = correct >= passThreshold
        Column(
            Modifier.fillMaxWidth().padding(vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(if (passed) "🎉" else "💪", style = MaterialTheme.typography.displayMedium)
            Text("$correct / ${items.size} correct", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                if (passed) passMessage else "Review the lesson and try again – you need $passThreshold to pass.",
                textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            OutlinedButton(onClick = { index = 0; selected = null; correct = 0; finished = false }) { Text("Try again") }
        }
        return
    }

    val item = items[index]
    val q = item.question
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        LinearProgressIndicator(progress = { index / items.size.toFloat() }, modifier = Modifier.fillMaxWidth())
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Question ${index + 1} of ${items.size}", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
            item.source?.let { Pill(it) }
        }
        Text(q.text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        if (q.code.isNotBlank()) CodeBlock(q.code)

        q.options.forEachIndexed { i, option ->
            val answered = selected != null
            val (border, bg) = when {
                answered && i == q.answer -> Success to Success.copy(alpha = 0.12f)
                answered && i == selected -> ErrorRed to ErrorRed.copy(alpha = 0.12f)
                else -> MaterialTheme.colorScheme.outline to Color.Transparent
            }
            Surface(
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, border),
                color = bg,
                modifier = Modifier.fillMaxWidth().clickable(enabled = !answered) {
                    selected = i
                    if (i == q.answer) correct++
                },
            ) {
                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${'A' + i}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    Text(
                        option.replace("\\n", "\n"),
                        modifier = Modifier.padding(start = 12.dp).weight(1f),
                        fontFamily = if (option.any { it in "[]()='\"" }) androidx.compose.ui.text.font.FontFamily.Monospace else null,
                    )
                    if (answered && i == q.answer) Text("✓", color = Success, fontWeight = FontWeight.Bold)
                    if (answered && i == selected && i != q.answer) Text("✗", color = ErrorRed, fontWeight = FontWeight.Bold)
                }
            }
        }

        AnimatedVisibility(visible = selected != null) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val right = selected == q.answer
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(12.dp)) {
                    Column(Modifier.padding(14.dp).fillMaxWidth()) {
                        Text(if (right) "Correct!" else "Not quite", fontWeight = FontWeight.Bold, color = if (right) Success else ErrorRed)
                        Text(q.explanation, modifier = Modifier.padding(top = 4.dp))
                    }
                }
                Button(
                    onClick = {
                        if (index + 1 < items.size) { index++; selected = null }
                        else { finished = true; onFinished(correct) }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text(if (index + 1 < items.size) "Next question" else "See results") }
            }
        }
    }
}
