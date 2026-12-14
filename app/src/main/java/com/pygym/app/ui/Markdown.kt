package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Tiny markdown subset: ## headings, - bullets, ``` fences, `code`, **bold**, paragraphs. */
sealed interface Block {
    data class Heading(val text: String) : Block
    data class Para(val text: String) : Block
    data class Bullet(val text: String) : Block
    data class Code(val code: String) : Block
}

fun parseBlocks(src: String): List<Block> {
    val out = mutableListOf<Block>()
    val lines = src.trimIndent().lines()
    var i = 0
    val para = StringBuilder()
    fun flush() { if (para.isNotBlank()) out += Block.Para(para.toString().trim()); para.clear() }
    while (i < lines.size) {
        val line = lines[i]
        when {
            line.trimStart().startsWith("```") -> {
                flush()
                val code = StringBuilder(); i++
                while (i < lines.size && !lines[i].trimStart().startsWith("```")) { code.appendLine(lines[i]); i++ }
                out += Block.Code(code.toString().trimEnd())
            }
            line.startsWith("## ") -> { flush(); out += Block.Heading(line.removePrefix("## ").trim()) }
            line.startsWith("- ") -> { flush(); out += Block.Bullet(line.removePrefix("- ").trim()) }
            line.isBlank() -> flush()
            else -> para.append(line.trim()).append(' ')
        }
        i++
    }
    flush()
    return out
}

@Composable
fun inline(text: String): AnnotatedString {
    val codeBg = MaterialTheme.colorScheme.surfaceVariant
    val codeFg = MaterialTheme.colorScheme.primary
    return remember(text, codeBg) {
        buildAnnotatedString {
            var i = 0
            while (i < text.length) {
                when {
                    text[i] == '`' -> {
                        val end = text.indexOf('`', i + 1)
                        if (end < 0) { append(text.substring(i)); i = text.length } else {
                            withStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = codeBg, color = codeFg, fontSize = 14.sp)) {
                                append(text.substring(i + 1, end))
                            }
                            i = end + 1
                        }
                    }
                    text.startsWith("**", i) -> {
                        val end = text.indexOf("**", i + 2)
                        if (end < 0) { append(text.substring(i)); i = text.length } else {
                            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(text.substring(i + 2, end)) }
                            i = end + 2
                        }
                    }
                    else -> {
                        val next = listOf(text.indexOf('`', i), text.indexOf("**", i)).filter { it >= 0 }.minOrNull() ?: text.length
                        append(text.substring(i, next)); i = next
                    }
                }
            }
        }
    }
}

@Composable
fun MarkdownText(src: String, modifier: Modifier = Modifier) {
    val blocks = remember(src) { parseBlocks(src) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        blocks.forEach { b ->
            when (b) {
                is Block.Heading -> Text(b.text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(top = 6.dp))
                is Block.Para -> Text(inline(b.text), style = MaterialTheme.typography.bodyLarge, lineHeight = 24.sp)
                is Block.Bullet -> Row {
                    Text("•  ", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.primary)
                    Text(inline(b.text), style = MaterialTheme.typography.bodyLarge, lineHeight = 24.sp)
                }
                is Block.Code -> CodeBlock(b.code)
            }
        }
    }
}

// ---------- Python syntax highlighting ----------

private val KEYWORDS = setOf(
    "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
    "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
    "not", "or", "pass", "raise", "return", "try", "while", "with", "yield", "match", "case",
)
private val BUILTINS = setOf(
    "print", "len", "range", "int", "str", "float", "list", "dict", "set", "tuple", "input", "type", "isinstance",
    "sum", "min", "max", "sorted", "enumerate", "zip", "map", "filter", "open", "abs", "round", "super", "self",
    "bool", "any", "all", "iter", "next", "repr", "object", "Exception", "ValueError", "TypeError", "KeyError",
    "hasattr", "getattr", "setattr", "frozenset", "reversed", "id", "hash", "divmod", "pow", "callable", "vars", "cls",
)

private data class Palette(val kw: Color, val str: Color, val num: Color, val com: Color, val fn: Color, val deco: Color)

private val DarkPalette = Palette(
    kw = Color(0xFFC792EA), str = Color(0xFFC3E88D), num = Color(0xFFF78C6C),
    com = Color(0xFF7F8C98), fn = Color(0xFF82AAFF), deco = Color(0xFFFFCB6B),
)

private val tokenRegex = Regex(
    "(#[^\\n]*)" +                                                     // 1 comment
        "|([rbfRBF]{0,2}(?:\"\"\"[\\s\\S]*?\"\"\"|'''[\\s\\S]*?'''|\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'))" + // 2 string
        "|(@[A-Za-z_][\\w.]*)" +                                          // 3 decorator
        "|\\b(\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?j?)\\b" +           // 4 number
        "|([A-Za-z_]\\w*)"                                                // 5 identifier
)

fun highlightPython(code: String): AnnotatedString {
    val p = DarkPalette
    return buildAnnotatedString {
        var last = 0
        for (m in tokenRegex.findAll(code)) {
            append(code.substring(last, m.range.first))
            val t = m.value
            val style = when {
                m.groups[1] != null -> SpanStyle(color = p.com, fontStyle = FontStyle.Italic)
                m.groups[2] != null -> SpanStyle(color = p.str)
                m.groups[3] != null -> SpanStyle(color = p.deco)
                m.groups[4] != null -> SpanStyle(color = p.num)
                t in KEYWORDS -> SpanStyle(color = p.kw, fontWeight = FontWeight.SemiBold)
                t in BUILTINS -> SpanStyle(color = p.fn)
                else -> null
            }
            if (style != null) withStyle(style) { append(t) } else append(t)
            last = m.range.last + 1
        }
        append(code.substring(last))
    }
}

val CodeBg = Color(0xFF1E2430)
val CodeFg = Color(0xFFE6EDF3)

@Composable
fun CodeBlock(code: String, modifier: Modifier = Modifier, label: String? = null) {
    val hl = remember(code) { highlightPython(code) }
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(CodeBg)
            .padding(12.dp)
    ) {
        if (label != null) {
            Text(label, color = Color(0xFF7F8C98), fontSize = 11.sp, fontFamily = FontFamily.Monospace,
                modifier = Modifier.padding(bottom = 6.dp))
        }
        Text(
            hl, color = CodeFg, fontFamily = FontFamily.Monospace, fontSize = 13.5.sp, lineHeight = 19.sp,
            softWrap = false, modifier = Modifier.horizontalScroll(rememberScrollState())
        )
    }
}

@Composable
fun OutputBlock(output: String, modifier: Modifier = Modifier) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFF0D1117))
            .padding(12.dp)
    ) {
        Text("OUTPUT", color = Color(0xFF4FD1A8), fontSize = 11.sp, fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold, modifier = Modifier.padding(bottom = 6.dp))
        Text(
            output.ifEmpty { "(no output)" }, color = Color(0xFFC9D1D9), fontFamily = FontFamily.Monospace,
            fontSize = 13.5.sp, lineHeight = 19.sp, softWrap = false,
            modifier = Modifier.horizontalScroll(rememberScrollState())
        )
    }
}
