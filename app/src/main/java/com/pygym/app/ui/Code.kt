package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pygym.app.data.RunResult
import com.pygym.app.ui.theme.CodeColors
import com.pygym.app.ui.theme.Danger
import com.pygym.app.ui.theme.Success

// ---------------------------------------------------------------- highlighting

private val KEYWORDS = setOf(
    "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
    "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
    "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
    "match", "case",
)
private val BUILTINS = setOf(
    "print", "len", "range", "input", "int", "float", "str", "bool", "list", "dict", "set", "tuple",
    "sum", "min", "max", "sorted", "enumerate", "zip", "open", "type", "isinstance", "abs", "round",
    "any", "all", "map", "filter", "repr", "reversed", "next", "iter", "self", "super", "Exception",
    "ValueError", "KeyError", "TypeError", "IndexError", "RuntimeError", "ZeroDivisionError",
)

private val TOKEN = Regex(
    """(?<comment>#[^\n]*)""" +
        """|(?<str>[rbfRBF]{0,2}(?:\"\"\"[\s\S]*?(?:\"\"\"|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))""" +
        """|(?<deco>@[A-Za-z_][\w.]*)""" +
        """|(?<num>\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)""" +
        """|(?<word>[A-Za-z_]\w*)""",
)

fun highlightPython(code: String): AnnotatedString = buildAnnotatedString {
    append(code)
    for (m in TOKEN.findAll(code)) {
        val g = m.groups
        val style = when {
            g["comment"] != null -> SpanStyle(color = CodeColors.comment, fontStyle = FontStyle.Italic)
            g["str"] != null -> SpanStyle(color = CodeColors.string)
            g["deco"] != null -> SpanStyle(color = CodeColors.decorator)
            g["num"] != null -> SpanStyle(color = CodeColors.number)
            g["word"] != null -> when (m.value) {
                in KEYWORDS -> SpanStyle(color = CodeColors.keyword, fontWeight = FontWeight.SemiBold)
                in BUILTINS -> SpanStyle(color = CodeColors.builtin)
                else -> null
            }
            else -> null
        }
        if (style != null) addStyle(style, m.range.first, m.range.last + 1)
    }
}

private object PythonHighlight : VisualTransformation {
    override fun filter(text: AnnotatedString) =
        TransformedText(highlightPython(text.text), OffsetMapping.Identity)
}

val CodeTextStyle = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 13.sp, lineHeight = 19.sp, color = CodeColors.text)

// ---------------------------------------------------------------- read-only code

@Composable
fun CodeBlock(code: String, modifier: Modifier = Modifier) {
    val highlighted = remember(code) { highlightPython(code) }
    Box(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(CodeColors.background)
            .horizontalScroll(rememberScrollState())
            .padding(12.dp),
    ) {
        Text(highlighted, style = CodeTextStyle, softWrap = false)
    }
}

// ---------------------------------------------------------------- editor

/** Adds the previous line's indentation (plus 4 after a colon) when Enter is pressed. */
fun autoIndent(old: TextFieldValue, new: TextFieldValue): TextFieldValue {
    val inserted = new.text.length - old.text.length
    val cursor = new.selection.start
    if (inserted != 1 || !new.selection.collapsed || cursor == 0 || new.text[cursor - 1] != '\n') return new
    if (new.text.removeRange(cursor - 1, cursor) != old.text) return new
    val lineStart = new.text.lastIndexOf('\n', cursor - 2) + 1
    val prevLine = new.text.substring(lineStart, cursor - 1)
    var indent = prevLine.takeWhile { it == ' ' }
    if (prevLine.trimEnd().endsWith(":")) indent += "    "
    if (indent.isEmpty()) return new
    val text = new.text.substring(0, cursor) + indent + new.text.substring(cursor)
    return TextFieldValue(text, TextRange(cursor + indent.length))
}

fun insertAtCursor(value: TextFieldValue, snippet: String, cursorOffset: Int = snippet.length): TextFieldValue {
    val start = value.selection.min
    val end = value.selection.max
    val text = value.text.substring(0, start) + snippet + value.text.substring(end)
    return TextFieldValue(text, TextRange(start + cursorOffset))
}

@Composable
fun CodeEditor(
    value: TextFieldValue,
    onValueChange: (TextFieldValue) -> Unit,
    modifier: Modifier = Modifier,
    minLines: Int = 10,
) {
    Column(modifier.clip(RoundedCornerShape(10.dp)).background(CodeColors.background)) {
        val lines = value.text.count { it == '\n' } + 1
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = (minLines * 19 + 24).dp)
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 12.dp),
        ) {
            Text(
                (1..lines).joinToString("\n"),
                style = CodeTextStyle.copy(color = CodeColors.gutter, textAlign = androidx.compose.ui.text.style.TextAlign.End),
                modifier = Modifier.padding(start = 8.dp, end = 10.dp),
            )
            BasicTextField(
                value = value,
                onValueChange = { onValueChange(autoIndent(value, it)) },
                textStyle = CodeTextStyle,
                cursorBrush = SolidColor(CodeColors.decorator),
                visualTransformation = PythonHighlight,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    keyboardType = KeyboardType.Ascii,
                ),
                modifier = Modifier.width(1200.dp).padding(end = 16.dp),
            )
        }
        SymbolBar { snippet, offset -> onValueChange(insertAtCursor(value, snippet, offset)) }
    }
}

@Composable
private fun SymbolBar(onInsert: (String, Int) -> Unit) {
    val symbols = listOf(
        "⇥" to ("    " to 4), "()" to ("()" to 1), "[]" to ("[]" to 1), "{}" to ("{}" to 1),
        ":" to (":" to 1), "\"\"" to ("\"\"" to 1), "'" to ("'" to 1), "=" to ("=" to 1),
        "_" to ("_" to 1), "." to ("." to 1), "," to ("," to 1), "#" to ("#" to 1),
        "f\"\"" to ("f\"\"" to 2), "+" to ("+" to 1), "-" to ("-" to 1), "*" to ("*" to 1),
        "/" to ("/" to 1), "<" to ("<" to 1), ">" to (">" to 1),
    )
    Row(
        Modifier
            .fillMaxWidth()
            .background(CodeColors.outputBg)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 4.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        symbols.forEach { (label, insert) ->
            Box(
                Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(CodeColors.background)
                    .clickable { onInsert(insert.first, insert.second) }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
            ) {
                Text(label, style = CodeTextStyle.copy(color = CodeColors.decorator, fontSize = 15.sp))
            }
        }
    }
}

// ---------------------------------------------------------------- output

@Composable
fun OutputPanel(result: RunResult?, running: Boolean, modifier: Modifier = Modifier, showMeta: Boolean = true) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(CodeColors.outputBg)
            .padding(12.dp),
    ) {
        Text(if (showMeta) "Output" else "Output when you run it", style = MaterialTheme.typography.labelMedium, color = CodeColors.gutter)
        Spacer(Modifier.size(6.dp))
        when {
            running -> Text("Running…", style = CodeTextStyle.copy(color = CodeColors.gutter))
            result == null -> Text("Press Run to see the output here.", style = CodeTextStyle.copy(color = CodeColors.gutter))
            else -> {
                val scroll = rememberScrollState()
                Column(Modifier.horizontalScroll(scroll)) {
                    if (result.output.isNotEmpty()) {
                        Text(result.output.trimEnd('\n'), style = CodeTextStyle.copy(color = CodeColors.outputText), softWrap = false)
                    }
                    if (result.error != null) {
                        Text(result.error, style = CodeTextStyle.copy(color = CodeColors.error), softWrap = false)
                    }
                    if (result.output.isEmpty() && result.error == null) {
                        Text("(no output: did you forget print()?)", style = CodeTextStyle.copy(color = CodeColors.gutter))
                    }
                }
                if (result.passed != null) {
                    Spacer(Modifier.size(8.dp))
                    Text(
                        (if (result.passed) "✓ " else "✗ ") + result.checkMessage,
                        color = if (result.passed) Success else Danger,
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    )
                }
                if (showMeta) Text(
                    "finished in ${"%.2f".format(result.seconds)}s",
                    style = MaterialTheme.typography.labelSmall,
                    color = CodeColors.gutter,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
    }
}

@Composable
fun StdinField(value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(CodeColors.background).padding(10.dp)) {
        Text("Input (one line per input() call)", style = MaterialTheme.typography.labelMedium, color = CodeColors.gutter)
        BasicTextField(
            value = value,
            onValueChange = onChange,
            textStyle = CodeTextStyle,
            cursorBrush = SolidColor(CodeColors.decorator),
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false),
            modifier = Modifier.fillMaxWidth().heightIn(min = 40.dp).padding(top = 4.dp),
        )
    }
}
