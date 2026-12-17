package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.Progress
import com.pygym.app.data.SAMPLES
import com.pygym.app.data.Workspace
import com.pygym.app.python.PythonRunner
import com.pygym.app.python.RunStatus
import kotlinx.coroutines.delay

private val SYMBOLS = listOf("⇥", ":", "(", ")", "[", "]", "{", "}", "\"", "'", "=", "_", ".", ",", "#", "+", "-", "*", "/", "<", ">", "!", "%", "f\"\"")

@Composable
fun IdeScreen(ide: IdeState, progress: Progress) {
    val context = LocalContext.current
    val session = PythonRunner.current?.takeIf { it.owner.startsWith("ide:") }
    var consoleOpen by remember { mutableStateOf(false) }
    var fontSize by remember { mutableStateOf(14) }
    var dialog by remember { mutableStateOf<String?>(null) }
    var checkResult by remember(ide.path) { mutableStateOf<Boolean?>(null) }
    val isPython = ide.path.endsWith(".py")
    val challenge = ide.challenge

    // Autosave shortly after typing stops.
    LaunchedEffect(ide.value.text) { delay(700); ide.save() }

    // Check challenge output when a run of this file ends.
    LaunchedEffect(session, session?.status) {
        val s = session ?: return@LaunchedEffect
        if (s.owner != "ide:${ide.path}" || challenge == null) return@LaunchedEffect
        if (s.status == RunStatus.FINISHED || s.status == RunStatus.FAILED) {
            delay(RunSessionPublishDelay)
            // Open-ended challenges (no fixed output) are solved by a run that finishes without an error.
            val ok = s.status == RunStatus.FINISHED &&
                (challenge.expect.isBlank() || PythonRunner.outputMatches(s.stdout, challenge.expect))
            checkResult = ok
            if (ok) progress.markSolved(challenge.id)
        }
    }

    val run = {
        ide.save()
        progress.countRun()
        consoleOpen = true
        checkResult = null
        PythonRunner.run(context, "ide:${ide.path}", ide.value.text, ide.workspace.workdirFor(ide.path), ide.path.substringAfterLast('/'))
        Unit
    }

    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).statusBarsPadding()) {
        IdeToolbar(
            ide = ide,
            running = session?.isActive == true,
            canRun = isPython,
            onRun = run,
            onStop = { PythonRunner.stop() },
            onMenu = { dialog = it },
            fontSize = fontSize,
            onFont = { fontSize = it.coerceIn(10, 22) },
        )
        if (challenge != null) ChallengeBanner(challenge, checkResult, progress.isSolved(challenge.id))
        Editor(ide, fontSize, Modifier.weight(1f))
        SymbolBar { sym ->
            when (sym) {
                "⇥" -> ide.insert("    ")
                "(" -> ide.insert("()", 1)
                "[" -> ide.insert("[]", 1)
                "{" -> ide.insert("{}", 1)
                "\"" -> ide.insert("\"\"", 1)
                "'" -> ide.insert("''", 1)
                "f\"\"" -> ide.insert("f\"\"", 1)
                else -> ide.insert(sym)
            }
        }
        if (consoleOpen && session != null) {
            ConsoleView(
                session,
                modifier = Modifier.fillMaxHeight(0.42f).padding(6.dp),
                fillHeight = true,
                onClose = { consoleOpen = false },
            )
        }
    }

    when (dialog) {
        "new" -> NameDialog("New file", "my_program.py", onDismiss = { dialog = null }) { name ->
            ide.workspace.create(name)?.let { ide.open(it) }
            dialog = null
        }
        "rename" -> NameDialog("Rename file", ide.path.substringAfterLast('/'), onDismiss = { dialog = null }) { name ->
            ide.rename(name)
            dialog = null
        }
        "delete" -> AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text("Delete ${ide.path.substringAfterLast('/')}?") },
            text = { Text("This can't be undone.") },
            confirmButton = { TextButton(onClick = { ide.deleteCurrent(); dialog = null }) { Text("Delete", color = ErrorRed) } },
            dismissButton = { TextButton(onClick = { dialog = null }) { Text("Cancel") } },
        )
        "reset" -> AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text("Reset to the original code?") },
            text = { Text("Your changes to this file will be replaced.") },
            confirmButton = { TextButton(onClick = { ide.original?.let { ide.replaceAll(it) }; dialog = null }) { Text("Reset") } },
            dismissButton = { TextButton(onClick = { dialog = null }) { Text("Cancel") } },
        )
        "solution" -> AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text("Solution") },
            text = { Column(Modifier.verticalScroll(rememberScrollState())) { CodeBlock(challenge?.solution.orEmpty()) } },
            confirmButton = { TextButton(onClick = { dialog = null }) { Text("Close") } },
        )
        "samples" -> AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text("Sample programs") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    SAMPLES.forEach { sample ->
                        Text(
                            sample.title,
                            modifier = Modifier.fillMaxWidth().clickable {
                                ide.workspace.create(sample.name, sample.code + "\n")?.let { ide.open(it) }
                                dialog = null
                            }.padding(vertical = 12.dp),
                        )
                        HorizontalDivider()
                    }
                }
            },
            confirmButton = { TextButton(onClick = { dialog = null }) { Text("Close") } },
        )
    }
}

/** Small delay so the throttled output has been published before checking it. */
private const val RunSessionPublishDelay = 150L

@Composable
private fun IdeToolbar(
    ide: IdeState,
    running: Boolean,
    canRun: Boolean,
    onRun: () -> Unit,
    onStop: () -> Unit,
    onMenu: (String) -> Unit,
    fontSize: Int,
    onFont: (Int) -> Unit,
) {
    var filesOpen by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) {
            Row(
                Modifier.clip(RoundedCornerShape(8.dp)).clickable { ide.save(); filesOpen = true }.padding(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("📄 ", fontSize = 16.sp)
                Text(
                    ide.path.substringAfterLast('/'),
                    fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Text(" ▾", color = MaterialTheme.colorScheme.primary)
            }
            DropdownMenu(expanded = filesOpen, onDismissRequest = { filesOpen = false }) {
                Workspace.Group.entries.forEach { group ->
                    val files = ide.workspace.list(group)
                    if (files.isEmpty()) return@forEach
                    Text(group.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                    files.forEach { f ->
                        DropdownMenuItem(
                            text = { Text(f.substringAfterLast('/'), fontFamily = FontFamily.Monospace, fontWeight = if (f == ide.path) FontWeight.Bold else null) },
                            onClick = { ide.open(f); filesOpen = false },
                        )
                    }
                }
                HorizontalDivider()
                DropdownMenuItem(text = { Text("＋ New file") }, onClick = { filesOpen = false; onMenu("new") })
                DropdownMenuItem(text = { Text("Sample programs…") }, onClick = { filesOpen = false; onMenu("samples") })
            }
        }
        TextButton(onClick = { ide.undo() }, enabled = ide.canUndo) { Text("↶", fontSize = 20.sp) }
        TextButton(onClick = { ide.redo() }, enabled = ide.canRedo) { Text("↷", fontSize = 20.sp) }
        Box {
            TextButton(onClick = { menuOpen = true }) { Text("⋮", fontSize = 20.sp) }
            DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                DropdownMenuItem(text = { Text("New file") }, onClick = { menuOpen = false; onMenu("new") })
                DropdownMenuItem(text = { Text("Sample programs…") }, onClick = { menuOpen = false; onMenu("samples") })
                DropdownMenuItem(text = { Text("Rename") }, onClick = { menuOpen = false; onMenu("rename") })
                if (ide.original != null) DropdownMenuItem(text = { Text("Reset to original") }, onClick = { menuOpen = false; onMenu("reset") })
                if (ide.challenge != null) DropdownMenuItem(text = { Text("Show solution") }, onClick = { menuOpen = false; onMenu("solution") })
                DropdownMenuItem(text = { Text("Larger text") }, onClick = { onFont(fontSize + 1) })
                DropdownMenuItem(text = { Text("Smaller text") }, onClick = { onFont(fontSize - 1) })
                DropdownMenuItem(text = { Text("Delete file", color = ErrorRed) }, onClick = { menuOpen = false; onMenu("delete") })
            }
        }
        if (running) {
            Button(onClick = onStop, colors = ButtonDefaults.buttonColors(containerColor = ErrorRed)) { Text("■ Stop") }
        } else {
            Button(onClick = onRun, enabled = canRun, colors = ButtonDefaults.buttonColors(containerColor = Success)) { Text("▶ Run") }
        }
    }
}

@Composable
private fun ChallengeBanner(challenge: ChallengeRef, result: Boolean?, solved: Boolean) {
    var expanded by remember(challenge.id) { mutableStateOf(false) }
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp).clickable { expanded = !expanded },
    ) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("🎯 Try it · ${challenge.title}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                when {
                    result == true -> Pill("✓ Correct!", Success)
                    result == false -> Pill("Not yet", ErrorRed)
                    solved -> Pill("✓ Solved", Success)
                }
                Text(if (expanded) " ▴" else " ▾", color = MaterialTheme.colorScheme.primary)
            }
            if (expanded) {
                RichText(challenge.prompt)
                if (challenge.expect.isNotBlank()) OutputBlock(challenge.expect)
                else Text("There's no fixed expected output: it counts as solved when your program runs to the end without an error.", color = Muted, fontSize = 13.sp)
            } else if (result == false) {
                Text(
                    if (challenge.expect.isNotBlank()) "Your output doesn't match the expected output yet. Tap to compare."
                    else "Your program stopped with an error. Fix it and run again.",
                    color = Muted, fontSize = 13.sp,
                )
            }
        }
    }
}

@Composable
private fun Editor(ide: IdeState, fontSize: Int, modifier: Modifier) {
    val vScroll = rememberScrollState()
    val hScroll = rememberScrollState()
    val transformation = remember { PythonVisualTransformation() }
    val isPython = ide.path.endsWith(".py")
    val style = TextStyle(fontFamily = FontFamily.Monospace, fontSize = fontSize.sp, lineHeight = (fontSize * 1.45f).sp, color = CodeFg)
    val lineCount = ide.value.text.count { it == '\n' } + 1
    BoxWithConstraints(modifier.fillMaxWidth().padding(horizontal = 6.dp).clip(RoundedCornerShape(10.dp)).background(CodeBg)) {
        val viewportHeight = maxHeight
        val viewportWidth = maxWidth
        Row(Modifier.fillMaxSize().verticalScroll(vScroll)) {
            Text(
                (1..lineCount).joinToString("\n"),
                style = style.copy(color = Muted, textAlign = TextAlign.End),
                modifier = Modifier.background(CodeHeader).padding(start = 6.dp, end = 6.dp, top = 8.dp, bottom = 8.dp).widthIn(min = 22.dp),
            )
            Box(Modifier.horizontalScroll(hScroll)) {
                BasicTextField(
                    value = ide.value,
                    onValueChange = { ide.update(IdeState.autoIndent(ide.value, it)) },
                    textStyle = style,
                    cursorBrush = SolidColor(PyYellow),
                    visualTransformation = if (isPython) transformation else androidx.compose.ui.text.input.VisualTransformation.None,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false),
                    modifier = Modifier
                        .widthIn(min = viewportWidth - 40.dp)
                        .heightIn(min = viewportHeight)
                        .padding(8.dp),
                )
            }
        }
    }
}

@Composable
private fun SymbolBar(onSymbol: (String) -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 4.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        SYMBOLS.forEach { sym ->
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable { onSymbol(sym) },
            ) {
                Text(
                    sym, fontFamily = FontFamily.Monospace, fontSize = 16.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                )
            }
        }
        Spacer(Modifier.padding(4.dp))
    }
}

@Composable
private fun NameDialog(title: String, initial: String, onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    var name by remember { mutableStateOf(initial) }
    val valid = Workspace.sanitize(name) != null
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                value = name, onValueChange = { name = it }, singleLine = true,
                supportingText = { Text("Letters, digits, _ - . (\".py\" is added if there's no extension)") },
                isError = !valid,
            )
        },
        confirmButton = { TextButton(onClick = { onConfirm(name) }, enabled = valid) { Text("OK") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
