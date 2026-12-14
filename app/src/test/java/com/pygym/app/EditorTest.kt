package com.pygym.app

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.pygym.app.ui.autoIndent
import com.pygym.app.ui.insertAtCursor
import org.junit.Assert.assertEquals
import org.junit.Test

class EditorTest {
    private fun typeNewline(text: String): TextFieldValue {
        val old = TextFieldValue(text, TextRange(text.length))
        val new = TextFieldValue(text + "\n", TextRange(text.length + 1))
        return autoIndent(old, new)
    }

    @Test fun indentsAfterColon() = assertEquals("for i in x:\n    ", typeNewline("for i in x:").text)
    @Test fun keepsCurrentIndent() = assertEquals("if a:\n    b = 1\n    ", typeNewline("if a:\n    b = 1").text)
    @Test fun nestedBlock() = assertEquals("    while x:\n        ", typeNewline("    while x:").text)
    @Test fun noIndentAtTopLevel() = assertEquals("x = 1\n", typeNewline("x = 1").text)

    @Test fun cursorMovesAfterIndent() = assertEquals(TextRange(13), typeNewline("def f():").selection)

    @Test fun insertReplacesSelection() {
        val v = insertAtCursor(TextFieldValue("print(x)", TextRange(6, 7)), "y")
        assertEquals("print(y)", v.text)
        assertEquals(TextRange(7), v.selection)
    }
}
