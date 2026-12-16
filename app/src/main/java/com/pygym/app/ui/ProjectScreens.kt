package com.pygym.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Course
import com.pygym.app.data.Progress
import com.pygym.app.data.Project

private val LEVELS = listOf("Beginner", "Intermediate", "Advanced")

fun levelColor(level: String) = when (level) { "Beginner" -> PyBlue; "Intermediate" -> PyYellow; else -> Success }

@Composable
fun ProjectsScreen(course: Course, progress: Progress, nav: Navigator) {
    val stepsTotal = course.projects.sumOf { it.steps.size }
    val stepsDone = course.projects.sumOf { p -> p.steps.count { progress.isStepDone(it.id) } }
    LazyColumn(
        Modifier.fillMaxSize().statusBarsPadding(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("🛠 Projects", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text("${course.projects.size} guided builds · $stepsDone / $stepsTotal steps done", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        LEVELS.forEach { level ->
            val projects = course.projects.filter { it.level == level }
            if (projects.isNotEmpty()) {
                item(key = "h-$level") { SectionTitle(level, Modifier.padding(top = 8.dp)) }
                items(projects, key = { it.id }) { p -> ProjectCard(course, p, progress, nav) }
            }
        }
    }
}

@Composable
private fun ProjectCard(course: Course, project: Project, progress: Progress, nav: Navigator) {
    val done = project.steps.count { progress.isStepDone(it.id) }
    val after = course.unit(project.after)
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().clickable { nav.openProject(project.id) },
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(project.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (done == project.steps.size) Pill("✓ Built", Success) else Pill("$done/${project.steps.size}", levelColor(project.level))
            }
            Text(project.summary, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (after != null) Text("Best after: ${after.title} (day ${after.days.last})", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            LinearProgressIndicator(progress = { done / project.steps.size.toFloat() }, modifier = Modifier.fillMaxWidth(), color = levelColor(project.level))
        }
    }
}

@Composable
fun ProjectScreen(project: Project, progress: Progress, nav: Navigator) {
    ScreenScaffold(project.title, nav::back) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "intro") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Pill(project.level, levelColor(project.level))
                        Pill("${project.steps.size} steps")
                    }
                    Text(project.summary, style = MaterialTheme.typography.bodyLarge)
                }
            }
            project.steps.forEachIndexed { i, step ->
                item(key = "${step.id}/title") {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 16.dp)) {
                        Text("Step ${i + 1}: ${step.title}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        if (progress.isStepDone(step.id)) Pill("✓", Success)
                    }
                }
                contentItems(step.id, step.blocks, nav)
                step.challenge?.let { c -> item(key = "${step.id}/challenge") { ChallengeCard(step.id, c, progress, nav) } }
                if (step.quiz.isNotEmpty()) {
                    item(key = "${step.id}/quiz") {
                        QuizCard(step.id, step.quiz) { correct -> progress.recordQuiz(step.id, correct) }
                    }
                }
                item(key = "${step.id}/done") {
                    val done = progress.isStepDone(step.id)
                    if (done) OutlinedButton(onClick = { progress.setStepDone(step.id, false) }, modifier = Modifier.fillMaxWidth()) { Text("✓ Step complete · tap to undo") }
                    else Button(onClick = { progress.setStepDone(step.id, true) }, modifier = Modifier.fillMaxWidth()) { Text("Mark step ${i + 1} complete") }
                }
            }
        }
    }
}
