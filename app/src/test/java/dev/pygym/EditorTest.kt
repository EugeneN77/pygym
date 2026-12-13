package dev.pygym

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EditorTest {
    private fun type(before: String, cursor: Int, s: String): TextFieldValue {
        val old = TextFieldValue(before, TextRange(cursor))
        val typed = TextFieldValue(before.substring(0, cursor) + s + before.substring(cursor), TextRange(cursor + s.length))
        return autoIndent(old, typed)
    }

    @Test
    fun newlineKeepsIndentAndAddsAfterColon() {
        assertEquals("if x:\n    ", type("if x:", 5, "\n").text)
        assertEquals("    a = 1\n    ", type("    a = 1", 9, "\n").text)
        assertEquals("    for i in r:  # loop\n        ", type("    for i in r:  # loop", 23, "\n").text)
        assertEquals("x = 1\n", type("x = 1", 5, "\n").text)
        assertEquals(10, type("if x:", 5, "\n").selection.start)
    }

    @Test
    fun pasteIsNotReindented() {
        assertEquals("if x:\na\nb", type("if x:", 5, "\na\nb").text)
    }

    @Test
    fun tabAndDedent() {
        val v = insert(TextFieldValue("x", TextRange(0)), INDENT)
        assertEquals("    x", v.text)
        assertEquals("x", dedent(TextFieldValue("    x", TextRange(4))).text)
    }

    @Test
    fun highlightKeepsTextAndColorsTokens() {
        val src = "def f(n):\n    # note\n    return n + 1  # \"x\"\nprint('hi')"
        val styled = highlight(src, CodeColors.Dark)
        assertEquals(src, styled.text)
        fun colorAt(i: Int) = styled.spanStyles.first { i >= it.start && i < it.end }.item.color
        assertEquals(CodeColors.Dark.keyword, colorAt(0))
        assertEquals(CodeColors.Dark.definition, colorAt(4))
        assertEquals(CodeColors.Dark.comment, colorAt(src.indexOf("# note")))
        assertEquals(CodeColors.Dark.number, colorAt(src.indexOf("1")))
        assertEquals(CodeColors.Dark.string, colorAt(src.indexOf("'hi'")))
        assertTrue(styled.spanStyles.none { it.start == src.indexOf("\"x\"") && it.item.color == CodeColors.Dark.string })
    }

    @Test
    fun lineOffsets() {
        assertEquals(0, GymModel.lineOffset("a\nbb\nc", 1))
        assertEquals(2, GymModel.lineOffset("a\nbb\nc", 2))
        assertEquals(5, GymModel.lineOffset("a\nbb\nc", 3))
        assertEquals(6, GymModel.lineOffset("a\nbb\nc", 9))
    }
}
