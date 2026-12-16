package com.pygym.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val codeShape = RoundedCornerShape(12.dp)

@Composable
fun CodeBlock(code: String, modifier: Modifier = Modifier, label: String = "python") {
    val clipboard = LocalClipboardManager.current
    var copied by remember(code) { mutableStateOf(false) }
    val highlighted = remember(code) { Highlighter.highlight(code) }
    Column(modifier.fillMaxWidth().clip(codeShape).background(CodeBg)) {
        Row(
            Modifier.fillMaxWidth().background(Color(0xFF0D1117)).padding(start = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(label, color = Color(0xFF8B949E), fontSize = 12.sp, fontFamily = FontFamily.Monospace, modifier = Modifier.weight(1f))
            TextButton(onClick = { clipboard.setText(AnnotatedString(code)); copied = true }) {
                Text(if (copied) "Copied ✓" else "Copy", fontSize = 12.sp, color = if (copied) Success else PyBlue)
            }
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
fun OutputBlock(output: String, verified: Boolean) {
    Column(
        Modifier.fillMaxWidth().clip(codeShape).background(Color(0xFF0A0F14)).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            if (verified) "OUTPUT · verified by running" else "OUTPUT",
            color = Success, fontSize = 11.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold,
        )
        Text(
            output, color = CodeFg, fontFamily = FontFamily.Monospace, fontSize = 13.sp, softWrap = false,
            modifier = Modifier.horizontalScroll(rememberScrollState()),
        )
    }
}

/** Renders light markdown: paragraphs, "- " bullets, numbered lines and `inline code`. */
@Composable
fun RichText(text: String, modifier: Modifier = Modifier) {
    val codeStyle = SpanStyle(
        fontFamily = FontFamily.Monospace,
        background = MaterialTheme.colorScheme.surfaceVariant,
        color = MaterialTheme.colorScheme.secondary,
        fontSize = 14.sp,
    )
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        text.split("\n").forEach { raw ->
            val line = raw.trimEnd()
            when {
                line.isBlank() -> Spacer(Modifier.width(0.dp))
                line.startsWith("- ") -> Row {
                    Text("•  ", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyLarge)
                    Text(inline(line.removePrefix("- "), codeStyle), style = MaterialTheme.typography.bodyLarge)
                }
                Regex("^\\d+\\. ").containsMatchIn(line) -> Row {
                    val num = line.substringBefore(". ")
                    Text("$num.  ", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Bold)
                    Text(inline(line.substringAfter(". "), codeStyle), style = MaterialTheme.typography.bodyLarge)
                }
                else -> Text(inline(line, codeStyle), style = MaterialTheme.typography.bodyLarge)
            }
        }
    }
}

private fun inline(s: String, codeStyle: SpanStyle): AnnotatedString = buildAnnotatedString {
    val parts = s.split("`")
    parts.forEachIndexed { i, part ->
        if (i % 2 == 1) withStyle(codeStyle) { append("\u00A0$part\u00A0") }
        else {
            // **bold**
            val bold = part.split("**")
            bold.forEachIndexed { j, b -> if (j % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(b) } else append(b) }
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
