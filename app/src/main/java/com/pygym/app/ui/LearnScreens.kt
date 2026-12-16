package com.pygym.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Block
import com.pygym.app.data.Course
import com.pygym.app.data.CourseUnit
import com.pygym.app.data.Lesson
import com.pygym.app.data.Progress

/** First day that still has an unfinished lesson. */
fun currentDay(course: Course, progress: Progress): Int =
    course.lessons.firstOrNull { !progress.isDone(it.id) }?.day ?: 90

@Composable
fun LearnHome(course: Course, progress: Progress, nav: Navigator) {
    val total = course.lessons.size
    val done = course.lessons.count { progress.isDone(it.id) }
    val day = currentDay(course, progress)
    val last = progress.lastLessonId?.let { course.lesson(it) }
    val nextUp = last?.takeIf { !progress.isDone(it.id) } ?: course.lessons.firstOrNull { !progress.isDone(it.id) }
    LazyColumn(
        modifier = Modifier.fillMaxSize().statusBarsPadding(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("🐍 PyGym", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text("Python for AI in 90 days · ${course.lessons.size} lessons · ${course.projects.size} projects",
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item {
            Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Day $day of 90", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            Text("$done of $total lessons complete", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text("🔥 ${progress.streak()}", style = MaterialTheme.typography.titleLarge)
                    }
                    LinearProgressIndicator(progress = { done / total.toFloat() }, modifier = Modifier.fillMaxWidth())
                    if (nextUp != null) {
                        Button(onClick = { nav.openLesson(nextUp.id) }, modifier = Modifier.fillMaxWidth()) {
                            Text(if (done == 0) "Start: ${nextUp.title}" else "Continue: ${nextUp.title}", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
        item {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier.fillMaxWidth().clickable { nav.openSearch() },
            ) {
                Text("🔍  Search lessons…", modifier = Modifier.padding(16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        items(course.blocks, key = { it.id }) { block -> BlockCard(block, progress, nav) }
        item {
            OutlinedButton(onClick = { nav.openUrl(course.videoUrl.ifBlank { course.videoAt(0) }) }, modifier = Modifier.fillMaxWidth()) {
                Text("▶ Watch the reference video")
            }
        }
    }
}

@Composable
private fun BlockCard(block: Block, progress: Progress, nav: Navigator) {
    val lessons = block.lessons
    val done = lessons.count { progress.isDone(it.id) }
    val accent = blockColor(block.id)
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().clickable { nav.openBlock(block.id) },
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = accent.copy(alpha = 0.2f), modifier = Modifier.size(40.dp)) {
                    Column(verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${block.id}", color = accent, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    }
                }
                Column(Modifier.weight(1f).padding(start = 12.dp)) {
                    Text(block.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text("Days ${block.days.first}–${block.days.last} · ${block.units.size} units · ${lessons.size} lessons",
                        color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                }
            }
            Text(block.focus, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
            LinearProgressIndicator(progress = { done / lessons.size.toFloat() }, modifier = Modifier.fillMaxWidth(), color = accent)
            Text("$done / ${lessons.size} complete", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

fun blockColor(id: Int) = when (id) { 1 -> PyBlue; 2 -> PyYellow; else -> Success }

@Composable
fun BlockScreen(course: Course, block: Block, progress: Progress, nav: Navigator) {
    ScreenScaffold("Block ${block.id}: ${block.title}", nav::back) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Pill("Days ${block.days.first}–${block.days.last}", blockColor(block.id))
                        Pill("Video ${fmt(block.videoStart)}–${fmt(block.videoEnd)}")
                    }
                    Text(block.focus, style = MaterialTheme.typography.bodyLarge)
                    InfoCard("What you'll learn", block.topics.joinToString("\n") { "- $it" })
                    InfoCard("What to skip", block.skip)
                    InfoCard("Outcome", block.outcome)
                    block.project?.let { InfoCard("Block project", it) }
                    OutlinedButton(onClick = { nav.openUrl(course.videoAt(block.videoStart)) }, modifier = Modifier.fillMaxWidth()) {
                        Text("▶ Watch this section of the video (${fmt(block.videoStart)})")
                    }
                    SectionTitle("Units", Modifier.padding(top = 8.dp))
                }
            }
            items(block.units, key = { it.id }) { unit -> UnitRow(unit, progress, nav) }
        }
    }
}

private fun fmt(seconds: Int) = "%d:%02d".format(seconds / 60, seconds % 60)

@Composable
private fun InfoCard(title: String, text: String) {
    Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            RichText(text)
        }
    }
}

@Composable
private fun UnitRow(unit: CourseUnit, progress: Progress, nav: Navigator) {
    val done = unit.lessons.count { progress.isDone(it.id) }
    val complete = done == unit.lessons.size
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().clickable { nav.openUnit(unit.id) },
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(unit.title, fontWeight = FontWeight.SemiBold)
                Text("Days ${unit.days.first}–${unit.days.last} · ${unit.lessons.size} lessons", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(unit.summary, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.size(8.dp))
            if (complete) Pill("✓", Success) else Pill("$done/${unit.lessons.size}")
        }
    }
}

@Composable
fun UnitScreen(course: Course, unit: CourseUnit, progress: Progress, nav: Navigator) {
    ScreenScaffold(unit.title, nav::back) { padding ->
        LazyColumn(
            Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 32.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                    Pill("Days ${unit.days.first}–${unit.days.last}", blockColor(unit.blockId))
                    Text(unit.summary, style = MaterialTheme.typography.bodyLarge)
                }
            }
            items(unit.lessons, key = { it.id }) { lesson -> LessonRow(lesson, progress, nav) }
        }
    }
}

@Composable
fun LessonRow(lesson: Lesson, progress: Progress, nav: Navigator, subtitle: String? = null) {
    val done = progress.isDone(lesson.id)
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().clickable { nav.openLesson(lesson.id) },
    ) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(shape = CircleShape, color = if (done) Success.copy(alpha = 0.2f) else MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.size(30.dp)) {
                Column(verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (done) "✓" else "${lesson.day}", color = if (done) Success else MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(lesson.title, fontWeight = FontWeight.Medium)
                Text(subtitle ?: buildString {
                    append("Day ${lesson.day}")
                    if (lesson.challenge != null) append(" · Try it")
                    if (lesson.quiz.isNotEmpty()) append(" · ${lesson.quiz.size}-question quiz")
                    if (lesson.challenge != null && progress.isSolved(lesson.id)) append(" ✓")
                }, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
fun SearchScreen(course: Course, progress: Progress, nav: Navigator) {
    var query by rememberSaveable { androidx.compose.runtime.mutableStateOf("") }
    val results = remember(query) { if (query.length < 2) emptyList() else course.search(query) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    ScreenScaffold("Search", nav::back) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).padding(horizontal = 16.dp)) {
            OutlinedTextField(
                value = query, onValueChange = { query = it }, singleLine = true,
                placeholder = { Text("e.g. dictionary, retry, embeddings, async") },
                modifier = Modifier.fillMaxWidth().focusRequester(focus),
            )
            Spacer(Modifier.size(8.dp))
            if (query.length >= 2) Text("${results.size} lessons", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(vertical = 8.dp)) {
                items(results, key = { it.id }) { lesson ->
                    LessonRow(lesson, progress, nav, subtitle = "Day ${lesson.day} · ${course.unit(lesson.unitId)?.title}")
                }
            }
        }
    }
}
