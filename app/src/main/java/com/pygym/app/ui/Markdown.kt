package com.pygym.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/** The small Markdown subset used by the lessons: paragraphs, bullets, numbered lists,
 *  ### headings, ``` code fences, **bold**, *italic* and `inline code`. */
sealed interface MdBlock {
    data class Paragraph(val text: String) : MdBlock
    data class Heading(val text: String) : MdBlock
    data class Bullet(val marker: String, val text: String) : MdBlock
    data class Code(val code: String) : MdBlock
}

fun parseMarkdown(src: String): List<MdBlock> {
    val blocks = mutableListOf<MdBlock>()
    val lines = src.lines()
    var i = 0
    val para = StringBuilder()
    fun flush() {
        if (para.isNotBlank()) blocks += MdBlock.Paragraph(para.toString().trim())
        para.clear()
    }
    val numbered = Regex("""^(\d+)\.\s+(.*)""")
    while (i < lines.size) {
        val line = lines[i]
        val trimmed = line.trim()
        when {
            trimmed.startsWith("```") -> {
                flush()
                val code = StringBuilder()
                i++
                while (i < lines.size && !lines[i].trim().startsWith("```")) {
                    code.appendLine(lines[i]); i++
                }
                blocks += MdBlock.Code(code.toString().trimEnd())
            }
            trimmed.isEmpty() -> flush()
            trimmed.startsWith("### ") -> { flush(); blocks += MdBlock.Heading(trimmed.removePrefix("### ")) }
            trimmed.startsWith("- ") || numbered.matches(trimmed) -> {
                flush()
                val m = numbered.find(trimmed)
                val marker = if (m != null) m.groupValues[1] + "." else "•"
                val text = StringBuilder(m?.groupValues?.get(2) ?: trimmed.removePrefix("- "))
                // continuation lines are indented
                while (i + 1 < lines.size && lines[i + 1].startsWith("  ") && lines[i + 1].isNotBlank() &&
                    !lines[i + 1].trim().startsWith("- ")
                ) {
                    i++; text.append(' ').append(lines[i].trim())
                }
                blocks += MdBlock.Bullet(marker, text.toString())
            }
            else -> para.append(trimmed).append(' ')
        }
        i++
    }
    flush()
    return blocks
}

fun inlineMarkdown(text: String, codeColor: Color, codeBg: Color): AnnotatedString = buildAnnotatedString {
    var i = 0
    while (i < text.length) {
        when {
            text.startsWith("**", i) -> {
                val end = text.indexOf("**", i + 2)
                if (end < 0) { append(text.substring(i)); i = text.length } else {
                    pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                    append(inlineMarkdown(text.substring(i + 2, end), codeColor, codeBg))
                    pop(); i = end + 2
                }
            }
            text[i] == '`' -> {
                val end = text.indexOf('`', i + 1)
                if (end < 0) { append(text.substring(i)); i = text.length } else {
                    pushStyle(SpanStyle(fontFamily = FontFamily.Monospace, color = codeColor, background = codeBg))
                    append(text.substring(i + 1, end).replace(' ', ' '))
                    pop(); i = end + 1
                }
            }
            text[i] == '*' && i + 1 < text.length && text[i + 1] != ' ' -> {
                val end = text.indexOf('*', i + 1)
                if (end < 0) { append(text[i]); i++ } else {
                    pushStyle(SpanStyle(fontStyle = FontStyle.Italic))
                    append(text.substring(i + 1, end))
                    pop(); i = end + 1
                }
            }
            else -> { append(text[i]); i++ }
        }
    }
}

@Composable
fun MarkdownText(src: String, modifier: Modifier = Modifier) {
    val blocks = remember(src) { parseMarkdown(src) }
    val codeColor = MaterialTheme.colorScheme.primary
    val codeBg = MaterialTheme.colorScheme.surfaceVariant
    val body = MaterialTheme.typography.bodyLarge
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        blocks.forEach { b ->
            when (b) {
                is MdBlock.Paragraph -> Text(inlineMarkdown(b.text, codeColor, codeBg), style = body)
                is MdBlock.Heading -> Text(
                    inlineMarkdown(b.text, codeColor, codeBg),
                    style = MaterialTheme.typography.titleMedium,
                )
                is MdBlock.Bullet -> Row(Modifier.padding(start = 4.dp)) {
                    Text(b.marker, style = body, color = MaterialTheme.colorScheme.primary, modifier = Modifier.width(22.dp))
                    Text(inlineMarkdown(b.text, codeColor, codeBg), style = body)
                }
                is MdBlock.Code -> CodeBlock(b.code)
            }
        }
    }
}
