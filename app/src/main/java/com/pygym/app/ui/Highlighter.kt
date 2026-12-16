package com.pygym.app.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.withStyle

/** A small, dependency-free syntax highlighter for Python (and good enough for shell/TOML/YAML). */
object Highlighter {
    private val keywords = setOf(
        "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
        "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
        "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
    )
    private val builtins = setOf(
        "print", "len", "range", "int", "float", "str", "bool", "list", "dict", "set", "tuple", "type",
        "open", "input", "sum", "min", "max", "sorted", "enumerate", "zip", "round", "isinstance", "super",
        "self", "abs", "map", "filter", "any", "all",
    )

    private val kw = SpanStyle(color = Color(0xFFFF7B72))
    private val builtin = SpanStyle(color = Color(0xFF79C0FF))
    private val string = SpanStyle(color = Color(0xFFA5D6FF))
    private val number = SpanStyle(color = Color(0xFFFFA657))
    private val comment = SpanStyle(color = Color(0xFF8B949E), fontStyle = FontStyle.Italic)
    private val decorator = SpanStyle(color = Color(0xFFD2A8FF))
    private val funcName = SpanStyle(color = Color(0xFFD2A8FF))

    fun highlight(code: String): AnnotatedString = buildAnnotatedString {
        var i = 0
        var prevWord = ""
        val n = code.length
        while (i < n) {
            val c = code[i]
            when {
                c == '#' -> {
                    val end = code.indexOf('\n', i).let { if (it == -1) n else it }
                    withStyle(comment) { append(code, i, end) }
                    i = end
                }
                c == '"' || c == '\'' -> {
                    val triple = code.startsWith("$c$c$c", i)
                    val quote = if (triple) "$c$c$c" else c.toString()
                    var j = i + quote.length
                    while (j < n) {
                        if (code[j] == '\\') { j += 2; continue }
                        if (code.startsWith(quote, j)) { j += quote.length; break }
                        if (!triple && code[j] == '\n') break
                        j++
                    }
                    j = j.coerceAtMost(n)
                    withStyle(string) { append(code, i, j) }
                    i = j
                }
                c == '@' && (i == 0 || code[i - 1] == '\n' || code[i - 1] == ' ') -> {
                    var j = i + 1
                    while (j < n && (code[j].isLetterOrDigit() || code[j] == '_' || code[j] == '.')) j++
                    withStyle(decorator) { append(code, i, j) }
                    i = j
                }
                c.isDigit() && (i == 0 || !(code[i - 1].isLetterOrDigit() || code[i - 1] == '_')) -> {
                    var j = i
                    while (j < n && (code[j].isLetterOrDigit() || code[j] == '.' || code[j] == '_')) j++
                    withStyle(number) { append(code, i, j) }
                    i = j
                }
                c.isLetter() || c == '_' -> {
                    var j = i
                    while (j < n && (code[j].isLetterOrDigit() || code[j] == '_')) j++
                    val word = code.substring(i, j)
                    // f-strings / byte strings: let the string branch colour the prefix + literal
                    if (word.length <= 2 && j < n && (code[j] == '"' || code[j] == '\'') && word.lowercase().all { it in "frb" }) {
                        withStyle(string) { append(word) }
                    } else {
                        when {
                            word in keywords -> withStyle(kw) { append(word) }
                            prevWord == "def" || prevWord == "class" -> withStyle(funcName) { append(word) }
                            word in builtins -> withStyle(builtin) { append(word) }
                            else -> append(word)
                        }
                    }
                    prevWord = word
                    i = j
                }
                else -> { append(c); i++ }
            }
        }
    }
}

/** Live syntax colouring for the editor. The text itself is unchanged, so offsets map 1:1. */
class PythonVisualTransformation : androidx.compose.ui.text.input.VisualTransformation {
    private var lastText: String? = null
    private var lastResult: AnnotatedString? = null

    override fun filter(text: AnnotatedString): androidx.compose.ui.text.input.TransformedText {
        val raw = text.text
        val highlighted = if (raw == lastText) lastResult!! else Highlighter.highlight(raw).also { lastText = raw; lastResult = it }
        return androidx.compose.ui.text.input.TransformedText(highlighted, androidx.compose.ui.text.input.OffsetMapping.Identity)
    }
}
