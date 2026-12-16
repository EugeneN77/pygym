package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.python.PythonRunner
import com.pygym.app.python.RunSession
import com.pygym.app.python.RunStatus

private val codeShape = RoundedCornerShape(12.dp)

/**
 * A highlighted code listing. Python examples get ▶ Run (output appears inline) and Edit (opens in the IDE).
 */
@Composable
fun CodeBlock(
    code: String,
    modifier: Modifier = Modifier,
    label: String = "python",
    onRun: (() -> Unit)? = null,
    onEdit: (() -> Unit)? = null,
    note: String? = null,
) {
    val clipboard = LocalClipboardManager.current
    var copied by remember(code) { mutableStateOf(false) }
    val highlighted = remember(code, label) {
        if (label == "python" || label == "py") Highlighter.highlight(code) else AnnotatedString(code)
    }
    Column(modifier.fillMaxWidth().clip(codeShape).background(CodeBg)) {
        Row(
            Modifier.fillMaxWidth().background(CodeHeader).padding(start = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(label, color = Muted, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
            if (note != null) {
                Text("  · $note", color = Muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { clipboard.setText(AnnotatedString(code)); copied = true }) {
                Text(if (copied) "Copied ✓" else "Copy", fontSize = 12.sp, color = if (copied) Success else PyBlue)
            }
            if (onEdit != null) TextButton(onClick = onEdit) { Text("Edit", fontSize = 12.sp, color = PyBlue) }
            if (onRun != null) TextButton(onClick = onRun) { Text("▶ Run", fontSize = 12.sp, color = Success, fontWeight = FontWeight.Bold) }
        }
        Text(
            highlighted,
            color = CodeFg,
            fontFamily = FontFamily.Monospace,
            fontSize = 13.sp,
            lineHeight = 19.sp,
            softWrap = false,
            modifier = Modifier.horizontalScroll(rememberScrollState()).padding(12.dp),
        )
    }
}

@Composable
fun OutputBlock(output: String, title: String = "EXPECTED OUTPUT") {
    Column(
        Modifier.fillMaxWidth().clip(codeShape).background(ConsoleBg).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(title, color = Success, fontSize = 11.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
        Text(
            output, color = CodeFg, fontFamily = FontFamily.Monospace, fontSize = 13.sp, softWrap = false,
            modifier = Modifier.horizontalScroll(rememberScrollState()),
        )
    }
}

/** Live output of a [RunSession], with an input box while the program waits in input(). */
@Composable
fun ConsoleView(
    session: RunSession,
    modifier: Modifier = Modifier,
    maxHeight: Int = 320,
    onClose: (() -> Unit)? = null,
    fillHeight: Boolean = false,
) {
    val scroll = rememberScrollState()
    LaunchedEffect(session.output.length) { scroll.animateScrollTo(scroll.maxValue) }
    Column(modifier.fillMaxWidth().clip(codeShape).background(ConsoleBg)) {
        Row(
            Modifier.fillMaxWidth().background(CodeHeader).padding(start = 12.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            StatusLabel(session)
            Spacer(Modifier.weight(1f))
            if (session.isActive) {
                TextButton(onClick = { PythonRunner.stop() }) { Text("■ Stop", color = ErrorRed, fontSize = 12.sp) }
            } else if (onClose != null) {
                TextButton(onClick = onClose) { Text("Close", color = Muted, fontSize = 12.sp) }
            }
        }
        val text = session.output
        val boxModifier = if (fillHeight) Modifier.weight(1f) else Modifier.heightIn(min = 36.dp, max = maxHeight.dp)
        Column(boxModifier.fillMaxWidth().verticalScroll(scroll).padding(12.dp)) {
            Text(
                if (text.isEmpty() && session.isActive) AnnotatedString("") else if (text.isEmpty()) AnnotatedString("(no output)") else text,
                color = if (text.isEmpty()) Muted else CodeFg,
                fontFamily = FontFamily.Monospace, fontSize = 13.sp, lineHeight = 18.sp, softWrap = true,
            )
        }
        if (session.status == RunStatus.WAITING_INPUT) InputLine(session)
    }
}

@Composable
private fun StatusLabel(session: RunSession) {
    val (label, color) = when (session.status) {
        RunStatus.STARTING -> "Starting Python…" to Muted
        RunStatus.RUNNING -> "Running…" to PyYellow
        RunStatus.WAITING_INPUT -> "Waiting for input" to PyYellow
        RunStatus.FINISHED -> "Finished in ${formatMs(session.elapsedMs)}" to Success
        RunStatus.FAILED -> "Error" to ErrorRed
        RunStatus.STOPPED -> "Stopped" to Muted
    }
    Text(label, color = color, fontSize = 12.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
}

private fun formatMs(ms: Long) = if (ms < 1000) "$ms ms" else "%.1f s".format(ms / 1000.0)

@Composable
private fun InputLine(session: RunSession) {
    var text by remember(session) { mutableStateOf("") }
    val send = { PythonRunner.sendInput(text); text = "" }
    Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            singleLine = true,
            placeholder = { Text(session.inputPrompt.trim().ifBlank { "Type input and press ↵" }, maxLines = 1) },
            textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace, color = CodeFg),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send, autoCorrectEnabled = false),
            keyboardActions = KeyboardActions(onSend = { send() }),
            modifier = Modifier.weight(1f),
        )
        TextButton(onClick = send) { Text("Send", color = Success) }
    }
}

@Composable
fun TipCard(kind: String, text: String) {
    val (icon, color, title) = when (kind) {
        "warning" -> Triple("⚠️", ErrorRed, "Warning")
        "note" -> Triple("📝", PyBlue, "Note")
        else -> Triple("💡", PyYellow, "Tip")
    }
    Surface(color = color.copy(alpha = 0.10f), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(12.dp)) {
            Text(icon, modifier = Modifier.padding(end = 10.dp))
            Column {
                Text(title, fontWeight = FontWeight.Bold, color = color, fontSize = 13.sp)
                RichText(text)
            }
        }
    }
}

/**
 * Renders the light markdown used by lessons: paragraphs, "- " bullets, "1. " lists, `inline code`,
 * **bold**, pipe tables and ``` fenced code.
 */
@Composable
fun RichText(text: String, modifier: Modifier = Modifier) {
    val codeStyle = SpanStyle(
        fontFamily = FontFamily.Monospace,
        background = MaterialTheme.colorScheme.surfaceVariant,
        color = MaterialTheme.colorScheme.secondary,
        fontSize = 14.sp,
    )
    val parts = remember(text) { splitFences(text) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        parts.forEach { part ->
            if (part.isCode) {
                CodeBlock(part.text, label = part.lang.ifBlank { "text" })
            } else {
                val lines = part.text.split("\n")
                var i = 0
                while (i < lines.size) {
                    val line = lines[i].trimEnd()
                    if (line.startsWith("|")) {
                        val table = ArrayList<String>()
                        while (i < lines.size && lines[i].trimStart().startsWith("|")) { table.add(lines[i].trim()); i++ }
                        MarkdownTable(table, codeStyle)
                        continue
                    }
                    when {
                        line.isBlank() -> Spacer(Modifier.height(2.dp))
                        line.trimStart().startsWith("- ") -> Row(Modifier.padding(start = (line.length - line.trimStart().length).dp * 4)) {
                            Text("•  ", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyLarge)
                            Text(inline(line.trimStart().removePrefix("- "), codeStyle), style = MaterialTheme.typography.bodyLarge)
                        }
                        Regex("^\\d+\\. ").containsMatchIn(line) -> Row {
                            val num = line.substringBefore(". ")
                            Text("$num.  ", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Bold)
                            Text(inline(line.substringAfter(". "), codeStyle), style = MaterialTheme.typography.bodyLarge)
                        }
                        else -> Text(inline(line, codeStyle), style = MaterialTheme.typography.bodyLarge)
                    }
                    i++
                }
            }
        }
    }
}

@Composable
private fun MarkdownTable(rows: List<String>, codeStyle: SpanStyle) {
    val cells = rows.filterNot { it.replace("|", "").replace("-", "").replace(":", "").isBlank() }
        .map { r -> r.trim('|').split("|").map { it.trim() } }
    if (cells.isEmpty()) return
    Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(8.dp)) {
            cells.forEachIndexed { r, row ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    row.forEach { cell ->
                        Text(
                            inline(cell, codeStyle),
                            modifier = Modifier.weight(1f).padding(horizontal = 4.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = if (r == 0) FontWeight.Bold else null,
                        )
                    }
                }
            }
        }
    }
}

private data class TextPart(val text: String, val isCode: Boolean, val lang: String = "")

private fun splitFences(text: String): List<TextPart> {
    val parts = ArrayList<TextPart>()
    val buf = StringBuilder()
    var inCode = false
    var lang = ""
    for (line in text.split("\n")) {
        if (line.trimStart().startsWith("```")) {
            if (buf.isNotEmpty() || inCode) parts.add(TextPart(buf.toString().trimEnd('\n'), inCode, lang))
            buf.clear()
            if (!inCode) lang = line.trim().removePrefix("```").trim().let { if (it == "py") "python" else it }
            inCode = !inCode
        } else {
            buf.append(line).append('\n')
        }
    }
    if (buf.isNotBlank()) parts.add(TextPart(buf.toString().trimEnd('\n'), inCode, lang))
    return parts
}

private fun inline(s: String, codeStyle: SpanStyle): AnnotatedString = buildAnnotatedString {
    val parts = s.split("`")
    parts.forEachIndexed { i, part ->
        if (i % 2 == 1) withStyle(codeStyle) { append("\u00A0$part\u00A0") }
        else {
            val bold = part.split("**")
            bold.forEachIndexed { j, b -> if (j % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(b) } else appendItalics(b) }
        }
    }
}

@Composable
fun Pill(text: String, color: Color = MaterialTheme.colorScheme.primary) {
    Surface(color = color.copy(alpha = 0.15f), shape = RoundedCornerShape(50)) {
        Text(
            text, color = color, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp), maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = modifier)
}

@Composable
fun Gap(h: Int = 8) = Spacer(Modifier.height(h.dp).width(h.dp))

private val ITALIC = Regex("""(?<![\w*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![\w*])""")

/** Appends text, rendering *single-asterisk* spans in italics. */
private fun AnnotatedString.Builder.appendItalics(text: String) {
    var last = 0
    for (m in ITALIC.findAll(text)) {
        append(text.substring(last, m.range.first))
        withStyle(SpanStyle(fontStyle = androidx.compose.ui.text.font.FontStyle.Italic)) { append(m.groupValues[1]) }
        last = m.range.last + 1
    }
    append(text.substring(last))
}
