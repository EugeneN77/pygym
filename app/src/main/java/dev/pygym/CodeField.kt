package dev.pygym

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

// ---------------------------------------------------------------------------
// Syntax highlighting. Styling only: CPython does real syntax checking.
// ---------------------------------------------------------------------------

private val KEYWORDS = setOf(
    "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
    "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
    "not", "or", "pass", "raise", "return", "try", "while", "with", "yield", "match", "case",
)
private val BUILTINS = setOf(
    "print", "input", "len", "range", "int", "float", "str", "bool", "list", "dict", "set", "tuple", "sum", "min",
    "max", "abs", "round", "sorted", "reversed", "enumerate", "zip", "map", "filter", "open", "type", "isinstance",
    "super", "self", "any", "all", "repr", "chr", "ord", "iter", "next", "object", "Exception", "ValueError",
    "TypeError", "KeyError", "IndexError", "ZeroDivisionError", "FileNotFoundError", "hasattr", "getattr", "setattr",
)

private val TOKEN = Regex(
    listOf(
        "(#[^\\n]*)",                                                   // 1 comment
        "([rbfuRBFU]{0,2}(?:\"\"\"[\\s\\S]*?(?:\"\"\"|\\z)|'''[\\s\\S]*?(?:'''|\\z)" +
            "|\"(?:\\\\.|[^\"\\\\\\n])*\"?|'(?:\\\\.|[^'\\\\\\n])*'?))",  // 2 string
        "\\b(0[xXoObB][0-9a-fA-F_]+|\\d[\\d_]*(?:\\.\\d*)?(?:[eE][+-]?\\d+)?j?)",    // 3 number
        "([A-Za-z_][A-Za-z0-9_]*)",                                     // 4 identifier
        "([-+*/%=<>!&|^~@:.,;()\\[\\]{}]+)",                             // 5 operator
    ).joinToString("|")
)

fun highlight(text: String, colors: CodeColors): AnnotatedString {
    val b = AnnotatedString.Builder(text)
    var previousWord: String? = null
    for (m in TOKEN.findAll(text)) {
        val r = m.range
        val g = m.groups
        val style = when {
            g[1] != null -> SpanStyle(color = colors.comment, fontStyle = FontStyle.Italic)
            g[2] != null -> SpanStyle(color = colors.string)
            g[3] != null -> SpanStyle(color = colors.number)
            g[4] != null -> {
                val word = m.value
                when {
                    previousWord == "def" || previousWord == "class" -> SpanStyle(color = colors.definition, fontWeight = FontWeight.SemiBold)
                    word in KEYWORDS -> SpanStyle(color = colors.keyword, fontWeight = FontWeight.SemiBold)
                    word in BUILTINS -> SpanStyle(color = colors.builtin)
                    else -> null
                }
            }
            else -> SpanStyle(color = colors.operator)
        }
        previousWord = if (g[4] != null) m.value else null
        if (style != null) b.addStyle(style, r.first, r.last + 1)
    }
    return b.toAnnotatedString()
}

// ---------------------------------------------------------------------------
// Editing helpers
// ---------------------------------------------------------------------------

const val INDENT = "    "

/** Keeps the previous line's indentation on a newline and adds a level after a block opener. */
fun autoIndent(old: TextFieldValue, new: TextFieldValue): TextFieldValue {
    val cursor = new.selection.start
    val isNewline = new.selection.collapsed && cursor > 0 && new.text.length == old.text.length + 1 &&
        new.text[cursor - 1] == '\n' && new.text.removeRange(cursor - 1, cursor) == old.text
    if (!isNewline) return new
    val lineStart = new.text.lastIndexOf('\n', cursor - 2) + 1
    val previous = new.text.substring(lineStart, cursor - 1)
    var indent = previous.takeWhile { it == ' ' || it == '\t' }
    val code = previous.substringBefore('#').trimEnd()
    if (code.endsWith(":")) indent += INDENT
    if (indent.isEmpty()) return new
    return insert(new, indent)
}

fun insert(value: TextFieldValue, s: String): TextFieldValue {
    val start = minOf(value.selection.start, value.selection.end)
    val end = maxOf(value.selection.start, value.selection.end)
    val text = value.text.replaceRange(start, end, s)
    return TextFieldValue(text, TextRange(start + s.length))
}

/** Removes up to one indentation level before the cursor's line content (Shift+Tab). */
fun dedent(value: TextFieldValue): TextFieldValue {
    val c = value.selection.start
    val lineStart = value.text.lastIndexOf('\n', c - 1) + 1
    val spaces = value.text.substring(lineStart).takeWhile { it == ' ' }.length.coerceAtMost(4)
    if (spaces == 0) return value
    return TextFieldValue(value.text.removeRange(lineStart, lineStart + spaces), TextRange((c - spaces).coerceAtLeast(lineStart)))
}

/**
 * A Python code field: line-number gutter, syntax colors, auto-indent, Tab and
 * Ctrl+Enter, plus optional marks for an error line and the current debug step.
 */
@Composable
fun CodeField(
    value: TextFieldValue,
    onValueChange: (TextFieldValue) -> Unit,
    fileName: String,
    errorLine: Int?,
    stepLine: Int?,
    onRun: () -> Unit,
    onFocus: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalCodeColors.current
    val transform = remember(colors) {
        VisualTransformation { TransformedText(highlight(it.text, colors), OffsetMapping.Identity) }
    }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val lineCount = value.text.count { it == '\n' } + 1
    val vertical = rememberScrollState()
    val horizontal = rememberScrollState()

    BoxWithConstraints(modifier.background(colors.background)) {
        val viewport = maxWidth
        val viewportHeight = maxHeight
        Row(Modifier.fillMaxSize().verticalScroll(vertical)) {
            Text(
                (1..lineCount).joinToString("\n"),
                style = CodeStyle.copy(color = colors.lineNumber, textAlign = TextAlign.End),
                modifier = Modifier
                    .background(colors.gutter)
                    .padding(start = 8.dp, end = 8.dp, top = 10.dp, bottom = 10.dp)
                    .widthIn(min = 28.dp),
            )
            Box(Modifier.weight(1f).horizontalScroll(horizontal)) {
                BasicTextField(
                    value = value,
                    onValueChange = { onValueChange(autoIndent(value, it)) },
                    textStyle = CodeStyle.copy(color = colors.text),
                    cursorBrush = SolidColor(colors.success),
                    visualTransformation = transform,
                    onTextLayout = { layout = it },
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        keyboardType = KeyboardType.Ascii,
                    ),
                    modifier = Modifier
                        .widthIn(min = viewport - 44.dp)
                        .heightIn(min = viewportHeight)
                        .testTag("code-$fileName")
                        .semantics { contentDescription = fileName }
                        .onFocusChanged { onFocus(it.isFocused) }
                        .onPreviewKeyEvent { e ->
                            if (e.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                            when {
                                e.key == Key.Enter && e.isCtrlPressed -> { onRun(); true }
                                e.key == Key.Tab && e.isShiftPressed -> { onValueChange(dedent(value)); true }
                                e.key == Key.Tab -> { onValueChange(insert(value, INDENT)); true }
                                else -> false
                            }
                        }
                        .drawBehind {
                            val l = layout ?: return@drawBehind
                            fun mark(line: Int?, color: Color) {
                                if (line == null || line < 1 || line > l.lineCount) return
                                val top = l.getLineTop(line - 1)
                                drawRect(color, Offset(0f, top + 10.dp.toPx()), Size(size.width, l.getLineBottom(line - 1) - top))
                            }
                            mark(stepLine, colors.stepLine)
                            mark(errorLine, colors.errorLine)
                        }
                        .padding(start = 10.dp, end = 16.dp, top = 10.dp, bottom = 10.dp),
                )
            }
        }
    }
}

/** Symbols that are awkward on a phone keyboard, shown above it while editing. */
val KEY_BAR = listOf("⇥", ":", "(", ")", "[", "]", "\"", "'", "=", "_", "#", "{", "}", "<", ">", "+", "-", "*", ",", ".")

@Composable
fun KeyBar(onKey: (String) -> Unit, modifier: Modifier = Modifier) {
    val colors = LocalCodeColors.current
    Row(modifier.fillMaxWidth().background(colors.gutter).horizontalScroll(rememberScrollState())) {
        KEY_BAR.forEach { k ->
            androidx.compose.material3.TextButton(onClick = { onKey(if (k == "⇥") INDENT else k) }) {
                Text(k, style = CodeStyle.copy(color = colors.text))
            }
        }
    }
}
