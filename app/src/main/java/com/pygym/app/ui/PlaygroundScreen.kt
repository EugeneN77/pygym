package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.RunResult
import kotlinx.coroutines.launch

private val PythonHighlighting = VisualTransformation { text ->
    TransformedText(highlightPython(text.text), OffsetMapping.Identity)
}

private val SYMBOLS = listOf("⇥", ":", "(", ")", "[", "]", "{", "}", "\"", "'", "=", "+", "-", "*", "/", "#", "_", ",", ".", "<", ">")

/** Applies Python-friendly editing: auto-indent after Enter (extra level after ':'). */
fun autoIndent(old: TextFieldValue, new: TextFieldValue): TextFieldValue {
    val inserted = new.text.length - old.text.length
    val cursor = new.selection.start
    if (inserted != 1 || !new.selection.collapsed || cursor == 0 || new.text[cursor - 1] != '\n') return new
    val before = new.text.substring(0, cursor - 1)
    val prevLine = before.substringAfterLast('\n')
    var indent = prevLine.takeWhile { it == ' ' }
    if (prevLine.trimEnd().endsWith(":")) indent += "    "
    if (indent.isEmpty()) return new
    val text = new.text.substring(0, cursor) + indent + new.text.substring(cursor)
    return TextFieldValue(text, TextRange(cursor + indent.length))
}

fun insertAtCursor(v: TextFieldValue, s: String): TextFieldValue {
    val start = v.selection.min
    val end = v.selection.max
    val text = v.text.substring(0, start) + s + v.text.substring(end)
    return TextFieldValue(text, TextRange(start + s.length))
}

@Composable
fun PlaygroundScreen(
    code: String,
    onCodeChange: (String) -> Unit,
    onRun: suspend (code: String, stdin: String) -> RunResult,
    onReset: () -> Unit,
) {
    var value by remember { mutableStateOf(TextFieldValue(code)) }
    // External changes (e.g. "Try it" from a lesson) replace the editor content.
    LaunchedEffect(code) { if (code != value.text) value = TextFieldValue(code, TextRange(code.length)) }
    var stdin by rememberSaveable { mutableStateOf("") }
    var showInput by rememberSaveable { mutableStateOf(false) }
    var result by remember { mutableStateOf<RunResult?>(null) }
    var running by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()

    fun update(v: TextFieldValue) {
        value = v
        if (v.text != code) onCodeChange(v.text)
    }

    Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        CodeEditor(value, ::update)

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    running = true
                    scope.launch {
                        result = onRun(value.text, stdin)
                        running = false
                        scroll.animateScrollTo(scroll.maxValue)
                    }
                },
                enabled = !running,
                modifier = Modifier.height(48.dp),
            ) {
                if (running) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                else Icon(Icons.Filled.PlayArrow, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text(if (running) "Running…" else "Run")
            }
            TextButton(onClick = { showInput = !showInput }) { Text(if (showInput) "Hide input" else "Input") }
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { result = null; onReset() }) { Text("Reset") }
        }

        if (showInput) {
            OutlinedTextField(
                value = stdin, onValueChange = { stdin = it },
                label = { Text("Input for input() — one value per line") },
                textStyle = TextStyle(fontFamily = FontFamily.Monospace),
                modifier = Modifier.fillMaxWidth(), minLines = 2,
            )
        }

        result?.let { r ->
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF0D1117))
                    .padding(12.dp)
                    .testTag("runOutput")
            ) {
                Text(
                    if (r.ok) "OUTPUT" else "ERROR",
                    color = if (r.ok) Color(0xFF4FD1A8) else Color(0xFFFF9A5C),
                    fontSize = 11.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(bottom = 6.dp),
                )
                Text(
                    AnnotatedString(r.output.trimEnd().ifEmpty { "(no output)" }),
                    color = Color(0xFFC9D1D9), fontFamily = FontFamily.Monospace, fontSize = 13.5.sp, lineHeight = 19.sp,
                    softWrap = false, modifier = Modifier.horizontalScroll(rememberScrollState()),
                )
            }
        }
        Text(
            "Runs real Python 3.13 on your device, offline. Programs are stopped after " +
                "${com.pygym.app.data.PythonRunner.TIME_LIMIT_SECONDS.toInt()} seconds.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(16.dp))
    }
}

/** Python code editor with line numbers, syntax highlighting, auto-indent and a symbol bar. */
@Composable
fun CodeEditor(value: TextFieldValue, onChange: (TextFieldValue) -> Unit, minHeight: Dp = 240.dp) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        // Editor with line numbers
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = minHeight + 20.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(CodeBg)
                .padding(vertical = 10.dp)
        ) {
            val lines = value.text.count { it == '\n' } + 1
            Text(
                (1..lines).joinToString("\n"),
                color = Color(0xFF5C6773), fontFamily = FontFamily.Monospace, fontSize = 14.sp, lineHeight = 20.sp,
                modifier = Modifier.padding(start = 8.dp, end = 8.dp),
            )
            BasicTextField(
                value = value,
                onValueChange = { onChange(autoIndent(value, it)) },
                textStyle = TextStyle(color = CodeFg, fontFamily = FontFamily.Monospace, fontSize = 14.sp, lineHeight = 20.sp),
                cursorBrush = SolidColor(PyYellow),
                visualTransformation = PythonHighlighting,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii,
                ),
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = minHeight)
                    .horizontalScroll(rememberScrollState())
                    .padding(end = 12.dp)
                    .testTag("codeEditor"),
            )
        }

        // Symbol bar: characters that are awkward to reach on phone keyboards
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SYMBOLS.forEach { s ->
                Text(
                    s, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 16.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .clickable { onChange(insertAtCursor(value, if (s == "⇥") "    " else s)) }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                )
            }
        }
    }
}
