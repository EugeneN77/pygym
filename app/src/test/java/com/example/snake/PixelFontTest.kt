package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class PixelFontTest {

    @Test
    fun everyCharacterWeDisplayHasAGlyph() {
        val shown = "0123456789 SNAKE TAP TO PLAY PAUSED GAME OVER SCORE HI"
        for (c in shown) assertNotNull("missing glyph '$c'", PixelFont.glyph(c))
    }

    @Test
    fun glyphsAreFiveRowsOfEqualWidth() {
        for (c in ('0'..'9') + ('A'..'Z')) {
            val g = PixelFont.glyph(c)!!
            assertEquals("rows of '$c'", 5, g.size)
            assertEquals("ragged '$c'", 1, g.map { it.length }.toSet().size)
        }
    }

    @Test
    fun widthCountsColumnsPlusOneSpacing() {
        // '1' and '0' are 3 columns wide; one spacer column between them.
        assertEquals(7f, PixelFont.width("10", 1f))
        assertEquals(14f, PixelFont.width("10", 2f))
    }

    @Test
    fun lowercaseIsDrawnAsUppercase() {
        assertEquals(PixelFont.glyph('A'), PixelFont.glyph('a'))
    }
}
