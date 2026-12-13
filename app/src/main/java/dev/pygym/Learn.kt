package dev.pygym

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
fun LearnScreen(model: GymModel) {
    var filter by rememberSaveable { mutableStateOf<Int?>(null) }
    val p = model.progress
    val course = model.course
    LazyVerticalGrid(
        columns = GridCells.Adaptive(300.dp),
        contentPadding = PaddingValues(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize().testTag("learn"),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Box(Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(22.dp))) {
                Landscape(p.solved.size / course.lessons.size.coerceAtLeast(1).toFloat(), Modifier.fillMaxSize())
                Column(Modifier.align(Alignment.BottomStart).padding(18.dp)) {
                    Text("PyGym", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                    Text(tr("Level ${p.level} · ${p.xp} XP · ${p.streak}-day streak", "Nivel ${p.level} · ${p.xp} XP · racha de ${p.streak} días"),
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onBackground)
                }
            }
        }
        item(span = { GridItemSpan(maxLineSpan) }) { ResumeCard(model) }
        item(span = { GridItemSpan(maxLineSpan) }) {
            Row(Modifier.horizontalScroll(rememberScrollState())) {
                ChoiceRow(listOf<Int?>(null, 0, 1, 2), filter, label = {
                    if (it == null) tr("All", "Todos") else Difficulty.entries[it].label.text()
                }) { filter = it }
            }
        }
        items(course.topics.filter { filter == null || it.level == filter }, key = { it.id }) { topic ->
            TopicCard(topic, p) { model.go(Screen.Lessons(topic.id)) }
        }
    }
}

@Composable
private fun ResumeCard(model: GymModel) {
    val lesson = model.resumeLesson() ?: return
    val p = model.progress
    val goal = model.config.goal
    Panel(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(tr("Continue", "Continuar"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                Text(lesson.title.text(), style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(model.course.topic(lesson.topicId)?.title?.text().orEmpty(), style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(onClick = { model.openLesson(lesson) }, modifier = Modifier.testTag("resume")) { Text(tr("Resume", "Seguir")) }
        }
        Spacer(Modifier.height(12.dp))
        Text(tr("Today: ${p.today.coerceAtMost(goal)} of $goal exercises", "Hoy: ${p.today.coerceAtMost(goal)} de $goal ejercicios"),
            style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(4.dp))
        LinearProgressIndicator(progress = { (p.today.toFloat() / goal).coerceAtMost(1f) }, modifier = Modifier.fillMaxWidth(),
            color = MaterialTheme.colorScheme.secondary)
    }
}

@Composable
private fun TopicCard(topic: Topic, p: Progress, onClick: () -> Unit) {
    val done = topic.lessons.count { it.id in p.solved }
    Panel(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).clickable(onClick = onClick).testTag("topic-${topic.id}")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(topic.difficulty.label.text(), difficultyColor(topic.level))
            Spacer(Modifier.weight(1f))
            if (done == topic.lessons.size) Icon(Icons.Default.CheckCircle, tr("Complete", "Completo"),
                tint = LocalCodeColors.current.success, modifier = Modifier.size(20.dp))
        }
        Spacer(Modifier.height(10.dp))
        Text(topic.title.text(), style = MaterialTheme.typography.titleMedium)
        Text(topic.blurb.text(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(12.dp))
        LinearProgressIndicator(progress = { done / topic.lessons.size.toFloat() }, modifier = Modifier.fillMaxWidth(),
            color = difficultyColor(topic.level))
        Spacer(Modifier.height(4.dp))
        Text(tr("$done of ${topic.lessons.size} solved", "$done de ${topic.lessons.size} resueltos"), style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LessonsScreen(model: GymModel, topicId: String) {
    val topic = model.course.topic(topicId) ?: return
    Scaffold(topBar = {
        TopAppBar(
            title = { Text(topic.title.text()) },
            navigationIcon = { IconButton(onClick = { model.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, tr("Back", "Atrás")) } },
        )
    }) { padding ->
        LazyVerticalGrid(
            columns = GridCells.Adaptive(340.dp),
            contentPadding = PaddingValues(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.padding(padding).fillMaxSize(),
        ) {
            items(topic.lessons, key = { it.id }) { lesson ->
                LessonCard(model, lesson, topic.lessons.indexOf(lesson) + 1, lesson.id in model.progress.solved)
            }
        }
    }
}

@Composable
private fun LessonCard(model: GymModel, lesson: Lesson, number: Int, solved: Boolean) {
    val colors = LocalCodeColors.current
    Panel(Modifier.fillMaxWidth().testTag("lesson-${lesson.id}")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("$number", style = MaterialTheme.typography.titleMedium, color = difficultyColor(lesson.level))
            Spacer(Modifier.width(10.dp))
            Text(lesson.title.text(), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            if (solved) Pill(tr("Solved", "Resuelto"), colors.success) else Pill("+${lesson.xp} XP", MaterialTheme.colorScheme.secondary)
        }
        Spacer(Modifier.height(8.dp))
        TaskBody(lesson)
        Spacer(Modifier.height(8.dp))
        Text(
            highlight(lesson.main.lines().take(4).joinToString("\n"), colors),
            style = CodeStyle.copy(color = colors.text),
            maxLines = 4, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(colors.background).padding(10.dp),
        )
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { model.openLesson(lesson) }, modifier = Modifier.testTag("open-${lesson.id}")) {
                Text(tr("Open", "Abrir"))
            }
            FilledTonalButton(onClick = { model.openLesson(lesson, runNow = true) }) {
                Icon(Icons.Default.PlayArrow, null); Spacer(Modifier.width(4.dp)); Text(tr("Run", "Ejecutar"))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlaygroundScreen(model: GymModel) {
    var creating by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf<Project?>(null) }
    Scaffold(
        topBar = { TopAppBar(title = { Text(tr("Playground", "Zona libre")) }) },
        floatingActionButton = {
            ExtendedFloatingActionButton(onClick = { creating = true }, icon = { Icon(Icons.Default.Add, null) },
                text = { Text(tr("New project", "Nuevo proyecto")) }, modifier = Modifier.testTag("new-project"))
        },
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().padding(horizontal = 16.dp)) {
            Text(tr("Free-form projects with main.py, utils.py and your own input. Projects don't earn XP.",
                "Proyectos libres con main.py, utils.py y tu propia entrada. Los proyectos no dan XP."),
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(12.dp))
            if (model.projects.isEmpty()) {
                Text(tr("No projects yet.", "Todavía no hay proyectos."), modifier = Modifier.padding(top = 24.dp))
            }
            model.projects.forEach { project ->
                Panel(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(18.dp))
                    .clickable { model.openProject(project) }.testTag("project-${project.name}")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(project.name, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        IconButton(onClick = { deleting = project }) { Icon(Icons.Default.Delete, tr("Delete ${project.name}", "Eliminar ${project.name}")) }
                    }
                }
            }
        }
    }
    if (creating) {
        var name by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { creating = false },
            title = { Text(tr("New project", "Nuevo proyecto")) },
            text = {
                OutlinedTextField(name, { name = it.take(48) }, label = { Text(tr("Name", "Nombre")) }, singleLine = true,
                    modifier = Modifier.widthIn(min = 200.dp).testTag("project-name"))
            },
            confirmButton = {
                TextButton(onClick = { model.createProject(name); creating = false }, modifier = Modifier.testTag("create")) {
                    Text(tr("Create", "Crear"))
                }
            },
            dismissButton = { TextButton(onClick = { creating = false }) { Text(tr("Cancel", "Cancelar")) } },
        )
    }
    deleting?.let { project ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text(tr("Delete “${project.name}”?", "¿Eliminar «${project.name}»?")) },
            text = { Text(tr("Its files and input are removed from this device.", "Sus archivos y su entrada se eliminan de este dispositivo.")) },
            confirmButton = { TextButton(onClick = { model.deleteProject(project); deleting = null }) { Text(tr("Delete", "Eliminar")) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text(tr("Cancel", "Cancelar")) } },
        )
    }
}
