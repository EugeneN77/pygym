package dev.pygym

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

private val FILES = listOf("main.py", "utils.py")

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun EditorScreen(model: GymModel, s: Session) {
    var showTask by rememberSaveable { mutableStateOf(false) }
    var confirmReset by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var focused by remember { mutableStateOf(false) }
    var outputCollapsed by rememberSaveable { mutableStateOf(false) }
    val ime = WindowInsets.isImeVisible

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                navigationIcon = {
                    IconButton(onClick = { model.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, tr("Back", "Atrás")) }
                },
                title = {
                    Text(s.lesson?.title?.text() ?: s.projectName.orEmpty(), maxLines = 1, overflow = TextOverflow.Ellipsis)
                },
                actions = {
                    if (s.lesson != null) IconButton(onClick = { showTask = true }) {
                        Icon(Icons.Default.Info, tr("Task and hint", "Tarea y pista"))
                    }
                    if (s.running) {
                        FilledTonalButton(onClick = model::stop, modifier = Modifier.testTag("stop")) {
                            Icon(Icons.Default.Close, null); Spacer(Modifier.width(4.dp)); Text(tr("Stop", "Detener"))
                        }
                    } else {
                        OutlinedButton(onClick = { model.run(true) }, modifier = Modifier.testTag("debug")) { Text(tr("Debug", "Depurar")) }
                        Spacer(Modifier.width(6.dp))
                        FilledTonalButton(onClick = { model.run(false) }, modifier = Modifier.testTag("run")) {
                            Icon(Icons.Default.PlayArrow, null); Spacer(Modifier.width(4.dp)); Text(tr("Run", "Ejecutar"))
                        }
                    }
                    Box {
                        IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, tr("More", "Más")) }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                            DropdownMenuItem(
                                text = { Text(if (s.split) tr("Single file view", "Ver un archivo") else tr("Split view", "Vista dividida")) },
                                onClick = { s.split = !s.split; menu = false },
                            )
                            if (s.lesson != null) DropdownMenuItem(
                                text = { Text(tr("Reset lesson", "Reiniciar lección")) },
                                leadingIcon = { Icon(Icons.Default.Refresh, null) },
                                onClick = { confirmReset = true; menu = false },
                            )
                        }
                    }
                },
            )
        },
    ) { padding ->
        BoxWithConstraints(Modifier.padding(padding).fillMaxSize().imePadding()) {
            val wide = maxWidth >= 680.dp && maxHeight >= 230.dp
            val roomForTask = maxHeight >= 420.dp
            val sideBySide = maxWidth * 0.55f >= 560.dp
            if (wide) {
                Row(Modifier.fillMaxSize()) {
                    Column(Modifier.weight(1.25f).fillMaxHeight()) {
                        if (s.lesson != null && roomForTask) TaskStrip(s.lesson)
                        Files(model, s, Modifier.weight(1f), canSideBySide = sideBySide, onFocus = { focused = it })
                        if (focused && ime) KeyBar(onKey = { model.typeText(it) })
                    }
                    VerticalDivider()
                    FeedbackPanel(model, s, Modifier.weight(1f).fillMaxHeight())
                }
            } else {
                // Compact: the task lives in a dialog; the output can fold away while typing.
                val collapse = outputCollapsed || (ime && focused)
                Column(Modifier.fillMaxSize()) {
                    Files(model, s, Modifier.weight(if (collapse) 1f else 0.55f), canSideBySide = false, onFocus = { focused = it })
                    if (focused && ime) KeyBar(onKey = { model.typeText(it) })
                    HorizontalDivider()
                    Row(
                        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainer),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (collapse) Box(Modifier.weight(1f)) { VerdictBar(s) { model.nextLesson() } } else Spacer(Modifier.weight(1f))
                        IconButton(onClick = { outputCollapsed = !outputCollapsed }) {
                            Icon(if (collapse) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                                if (collapse) tr("Show results", "Mostrar resultados") else tr("Hide results", "Ocultar resultados"))
                        }
                    }
                    if (!collapse) FeedbackPanel(model, s, Modifier.weight(0.45f))
                }
            }
        }
    }

    if (showTask && s.lesson != null) {
        AlertDialog(
            onDismissRequest = { showTask = false },
            confirmButton = { TextButton(onClick = { showTask = false }) { Text(tr("Got it", "Entendido")) } },
            title = { Text(s.lesson.title.text()) },
            text = { Column(Modifier.verticalScroll(rememberScrollState())) { TaskBody(s.lesson) } },
        )
    }
    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            confirmButton = { TextButton(onClick = { model.resetLesson(); confirmReset = false }) { Text(tr("Reset", "Reiniciar")) } },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text(tr("Cancel", "Cancelar")) } },
            title = { Text(tr("Reset this lesson?", "¿Reiniciar esta lección?")) },
            text = { Text(tr("Both files go back to the starter code. Your XP and badges stay.",
                "Ambos archivos vuelven al código inicial. Tu XP y tus insignias se conservan.")) },
        )
    }
}

@Composable
fun TaskBody(lesson: Lesson) {
    var hint by rememberSaveable(lesson.id) { mutableStateOf(false) }
    Text(markdownLite(lesson.task.text()), style = MaterialTheme.typography.bodyMedium)
    Spacer(Modifier.height(8.dp))
    if (hint) {
        Text(markdownLite(lesson.hint.text()), style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.secondary)
    } else {
        TextButton(onClick = { hint = true }, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
            Text(tr("Reveal hint", "Mostrar pista"))
        }
    }
}

@Composable
private fun TaskStrip(lesson: Lesson) {
    Column(
        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerLow)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) { TaskBody(lesson) }
}

@Composable
private fun Files(model: GymModel, s: Session, modifier: Modifier, canSideBySide: Boolean, onFocus: (Boolean) -> Unit) {
    val report = s.report?.takeIf { !s.stale }
    val problem = report?.problem
    val step = report?.steps?.getOrNull(s.step)?.takeIf { s.tab == FeedbackTab.Steps }
    @Composable
    fun field(index: Int, m: Modifier) {
        val name = FILES[index]
        CodeField(
            value = if (index == 0) s.main else s.utils,
            onValueChange = if (index == 0) model::editMain else model::editUtils,
            fileName = name,
            errorLine = problem?.takeIf { (it.file ?: "main.py") == name }?.line,
            stepLine = step?.takeIf { it.file == name }?.line,
            onRun = { model.run(false) },
            onFocus = { if (it) s.file = index; onFocus(it) },
            modifier = m,
        )
    }
    Column(modifier) {
        if (!s.split) {
            TabRow(selectedTabIndex = s.file, containerColor = LocalCodeColors.current.gutter) {
                FILES.forEachIndexed { i, name ->
                    Tab(selected = s.file == i, onClick = { s.file = i }, text = { Text(name, style = CodeStyle) },
                        modifier = Modifier.testTag("tab-$name"))
                }
            }
            field(s.file, Modifier.weight(1f).fillMaxWidth())
        } else if (canSideBySide) {
            Row(Modifier.weight(1f)) {
                FILES.indices.forEach { i ->
                    Column(Modifier.weight(1f)) {
                        FileLabel(FILES[i])
                        field(i, Modifier.weight(1f).fillMaxWidth())
                    }
                    if (i == 0) VerticalDivider()
                }
            }
        } else {
            FILES.indices.forEach { i ->
                FileLabel(FILES[i])
                field(i, Modifier.weight(1f).fillMaxWidth())
                if (i == 0) HorizontalDivider()
            }
        }
    }
}

@Composable
private fun FileLabel(name: String) {
    Text(name, style = CodeStyle, color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.fillMaxWidth().background(LocalCodeColors.current.gutter).padding(horizontal = 12.dp, vertical = 6.dp))
}

/** Renders `code` spans in monospace; the course uses nothing more elaborate. */
@Composable
fun markdownLite(text: String) = androidx.compose.ui.text.buildAnnotatedString {
    val code = androidx.compose.ui.text.SpanStyle(fontFamily = Mono, background = MaterialTheme.colorScheme.surfaceVariant)
    val bold = androidx.compose.ui.text.SpanStyle(fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
    var i = 0
    while (i < text.length) {
        when {
            text[i] == '`' && text.indexOf('`', i + 1) > i -> {
                val end = text.indexOf('`', i + 1)
                pushStyle(code); append(text.substring(i + 1, end)); pop(); i = end + 1
            }
            text.startsWith("**", i) && text.indexOf("**", i + 2) > i -> {
                val end = text.indexOf("**", i + 2)
                pushStyle(bold); append(text.substring(i + 2, end)); pop(); i = end + 2
            }
            text[i] == '*' && text.indexOf('*', i + 1) > i -> {
                val end = text.indexOf('*', i + 1)
                pushStyle(androidx.compose.ui.text.SpanStyle(fontStyle = androidx.compose.ui.text.font.FontStyle.Italic))
                append(text.substring(i + 1, end)); pop(); i = end + 1
            }
            else -> { append(text[i]); i++ }
        }
    }
}
