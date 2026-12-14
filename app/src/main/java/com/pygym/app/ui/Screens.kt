package com.pygym.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SmartDisplay
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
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
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.pygym.app.AppViewModel
import com.pygym.app.data.Block
import com.pygym.app.data.Curriculum
import com.pygym.app.data.Day
import com.pygym.app.ui.theme.PyYellow

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScreenScaffold(
    title: String,
    navigationIcon: @Composable () -> Unit = {},
    actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {},
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = navigationIcon,
                actions = actions,
            )
        },
        content = content,
    )
}

fun videoLink(c: Curriculum, block: Block) = "${c.videoUrl}?t=${block.videoStart}"

// ===================================================================== HOME

@Composable
fun HomeScreen(vm: AppViewModel, c: Curriculum) {
    val p = vm.progress
    val next = c.day(p.nextDay())!!
    val done = p.completed.size
    ScreenScaffold("PyGym AI") { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text("Python for AI in 90 days", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                "From your first print() to a deployed RAG assistant, one short lesson a day.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("$done / 90 days complete", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        Icon(Icons.Filled.LocalFireDepartment, null, tint = PyYellow)
                        Text(" ${vm.streak()}-day streak", style = MaterialTheme.typography.labelLarge)
                    }
                    LinearProgressIndicator(progress = { done / 90f }, modifier = Modifier.fillMaxWidth())
                }
            }

            Card(
                onClick = { vm.openLesson(next.day) },
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            if (done == 0) "Start here" else if (done == 90) "All done! Review" else "Continue",
                            style = MaterialTheme.typography.labelLarge,
                        )
                        Text("Day ${next.day}: ${next.title}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                        Text(next.summary, style = MaterialTheme.typography.bodyMedium)
                        Text("≈ ${next.minutes} min · ${c.block(next.block).title}", style = MaterialTheme.typography.labelMedium)
                    }
                    Icon(Icons.Filled.PlayArrow, "Open", Modifier.size(40.dp))
                }
            }

            Text("Your three blocks", style = MaterialTheme.typography.titleMedium)
            c.blocks.forEach { b ->
                val count = b.range.count { it in p.completed }
                Card(onClick = { vm.selectTab(com.pygym.app.Tab.Plan) }) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Block ${b.id} · Days ${b.firstDay}–${b.lastDay}", style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.primary)
                        Text(b.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                        Text(b.focus, style = MaterialTheme.typography.bodyMedium)
                        LinearProgressIndicator(progress = { count / 30f }, modifier = Modifier.fillMaxWidth())
                        Text("$count / 30 · Goal: ${b.outcome}", style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Spacer(Modifier.size(8.dp))
        }
    }
}

// ===================================================================== PLAN

@Composable
fun PlanScreen(vm: AppViewModel, c: Curriculum) {
    val p = vm.progress
    val listState = rememberLazyListState()
    var expanded by rememberSaveable { mutableStateOf(setOf<Int>()) }
    ScreenScaffold("90-Day Plan") { padding ->
        LazyColumn(
            state = listState,
            modifier = Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(bottom = 24.dp),
        ) {
            c.blocks.forEach { b ->
                item(key = "block${b.id}") {
                    BlockHeader(
                        c, b, b.range.count { it in p.completed },
                        expanded = b.id in expanded,
                        onToggle = { expanded = if (b.id in expanded) expanded - b.id else expanded + b.id },
                    )
                }
                items(c.days.filter { it.block == b.id }, key = { it.day }) { d ->
                    DayRow(d, done = p.isComplete(d.day), score = p.quizScore(d), passed = d.day in p.taskPassed) {
                        vm.openLesson(d.day)
                    }
                }
            }
        }
    }
}

@Composable
private fun BlockHeader(c: Curriculum, b: Block, count: Int, expanded: Boolean, onToggle: () -> Unit) {
    val uri = LocalUriHandler.current
    Surface(color = MaterialTheme.colorScheme.primaryContainer, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable(onClick = onToggle)) {
                Column(Modifier.weight(1f)) {
                    Text("Block ${b.id} · Days ${b.firstDay}–${b.lastDay} · $count/30", style = MaterialTheme.typography.labelLarge)
                    Text(b.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                }
                Icon(if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, "Details")
            }
            if (expanded) {
                Spacer(Modifier.size(8.dp))
                Text("Focus: ${b.focus}", style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.size(6.dp))
                Text("Key topics", style = MaterialTheme.typography.labelLarge)
                b.topics.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
                if (b.skip.isNotEmpty()) {
                    Spacer(Modifier.size(6.dp))
                    Text("What to skip for now: ${b.skip}", style = MaterialTheme.typography.bodyMedium)
                }
                if (b.project.isNotEmpty()) {
                    Spacer(Modifier.size(6.dp))
                    Text("Project: ${b.project}", style = MaterialTheme.typography.bodyMedium)
                }
                Spacer(Modifier.size(6.dp))
                Text("Day ${b.lastDay} outcome: ${b.outcome}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                TextButton(onClick = { uri.openUri(videoLink(c, b)) }) {
                    Icon(Icons.Filled.SmartDisplay, null)
                    Spacer(Modifier.width(6.dp))
                    Text("Watch this block in the video (${b.videoTime})")
                }
            }
        }
    }
}

@Composable
private fun DayRow(d: Day, done: Boolean, score: Pair<Int, Int>?, passed: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            if (done) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked,
            contentDescription = if (done) "Complete" else "Not complete",
            tint = if (done) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.outline,
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text("Day ${d.day} · ${d.title}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Text(d.summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1, overflow = TextOverflow.Ellipsis)
            val bits = buildList {
                if (score != null) add("Quiz ${score.first}/${score.second}")
                if (passed) add("Exercise ✓")
            }
            if (bits.isNotEmpty()) Text(bits.joinToString(" · "), style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary)
        }
        Icon(Icons.AutoMirrored.Filled.ArrowForward, null, tint = MaterialTheme.colorScheme.outline)
    }
    HorizontalDivider(Modifier.padding(start = 52.dp))
}

// ===================================================================== PLAYGROUND

@Composable
fun PlaygroundScreen(vm: AppViewModel) {
    var value by remember { mutableStateOf(TextFieldValue(vm.playgroundCode)) }
    ScreenScaffold(
        "Playground",
        actions = {
            IconButton(onClick = {
                value = TextFieldValue(AppViewModel.DEFAULT_PLAYGROUND)
                vm.playgroundCode = value.text
                vm.playgroundStdin = "Ada"
                vm.playgroundResult = null
            }) { Icon(Icons.Filled.Refresh, "Reset code") }
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            CodeEditor(value, onValueChange = { value = it; vm.playgroundCode = it.text }, minLines = 12)
            StdinField(vm.playgroundStdin, { vm.playgroundStdin = it })
            Button(onClick = { vm.runPlayground() }, enabled = !vm.running, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Filled.PlayArrow, null)
                Spacer(Modifier.width(6.dp))
                Text(if (vm.running) "Running…" else "Run")
            }
            OutputPanel(vm.playgroundResult, vm.running)
            Text(
                "Runs real Python 3.13 on your phone, offline. Standard library only: " +
                    "packages like anthropic or fastapi need your computer.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

// ===================================================================== ABOUT

@Composable
fun AboutScreen(vm: AppViewModel, c: Curriculum) {
    val uri = LocalUriHandler.current
    var confirmReset by remember { mutableStateOf(false) }
    ScreenScaffold("About") { padding ->
        Column(
            Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("How this course works", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            MarkdownText(
                """
                Each day has three parts:

                - **Learn**: a short explanation with runnable examples (tap **Try it** to edit and run them)
                - **Quiz**: three questions with explanations
                - **Practice**: a coding exercise checked automatically on your phone

                Finish the quiz and pass the exercise to complete a day. Code that needs internet or
                third-party packages (the Anthropic SDK, FastAPI, uv...) is marked **Run on your computer**.

                The plan follows three 30-day blocks for aspiring AI engineers: **Core Language**,
                **Python for AI** and **Engineering Like a Pro**.
                """.trimIndent(),
            )
            OutlinedButton(onClick = { uri.openUri(c.videoUrl) }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Filled.SmartDisplay, null)
                Spacer(Modifier.width(8.dp))
                Text("Watch the reference video")
            }
            c.blocks.forEach { b ->
                Card {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Block ${b.id}: ${b.title} (Days ${b.firstDay}–${b.lastDay})", style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold)
                        Text("Video ${b.videoTime}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.clickable { uri.openUri(videoLink(c, b)) })
                        Text(b.outcome, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            Spacer(Modifier.size(8.dp))
            FilledTonalButton(onClick = { confirmReset = true }, modifier = Modifier.fillMaxWidth()) {
                Text("Reset all progress")
            }
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("PyGym AI · works offline", style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            title = { Text("Reset progress?") },
            text = { Text("This clears completed days, quiz answers, saved code and your streak.") },
            confirmButton = { TextButton(onClick = { vm.resetProgress(); confirmReset = false }) { Text("Reset") } },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text("Cancel") } },
        )
    }
}
