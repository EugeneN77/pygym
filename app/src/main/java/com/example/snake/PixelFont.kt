package com.example.snake

import android.graphics.Canvas
import android.graphics.Paint

/** Tiny 5-row bitmap font for the LCD look. Glyph rows use '1' for a lit pixel. */
object PixelFont {
    const val HEIGHT = 5

    private val glyphs: Map<Char, List<String>> = mapOf(
        '0' to "111 101 101 101 111", '1' to "010 110 010 010 111",
        '2' to "111 001 111 100 111", '3' to "111 001 111 001 111",
        '4' to "101 101 111 001 001", '5' to "111 100 111 001 111",
        '6' to "111 100 111 101 111", '7' to "111 001 001 010 010",
        '8' to "111 101 111 101 111", '9' to "111 101 111 001 111",
        'A' to "010 101 111 101 101", 'B' to "110 101 110 101 110",
        'C' to "011 100 100 100 011", 'D' to "110 101 101 101 110",
        'E' to "111 100 110 100 111", 'F' to "111 100 110 100 100",
        'G' to "011 100 101 101 011", 'H' to "101 101 111 101 101",
        'I' to "111 010 010 010 111", 'J' to "001 001 001 101 010",
        'K' to "101 101 110 101 101", 'L' to "100 100 100 100 111",
        'M' to "10001 11011 10101 10001 10001", 'N' to "1001 1101 1011 1001 1001",
        'O' to "010 101 101 101 010", 'P' to "110 101 110 100 100",
        'Q' to "010 101 101 110 011", 'R' to "110 101 110 101 101",
        'S' to "011 100 010 001 110", 'T' to "111 010 010 010 010",
        'U' to "101 101 101 101 111", 'V' to "101 101 101 101 010",
        'W' to "10001 10001 10101 11011 10001", 'X' to "101 101 010 101 101",
        'Y' to "101 101 010 010 010", 'Z' to "111 001 010 100 111",
        ' ' to "00 00 00 00 00", '-' to "000 000 111 000 000",
        '<' to "001 011 111 011 001", '>' to "100 110 111 110 100",
    ).mapValues { it.value.split(' ') }

    fun glyph(c: Char): List<String>? = glyphs[c.uppercaseChar()]

    /** Width in screen units of [text] drawn with pixel size [px]. */
    fun width(text: String, px: Float): Float {
        if (text.isEmpty()) return 0f
        val cols = text.sumOf { glyph(it)?.first()?.length ?: 0 } + text.length - 1
        return cols * px
    }

    /** Draws [text] with its top-left corner at ([x], [y]). */
    fun draw(canvas: Canvas, text: String, x: Float, y: Float, px: Float, paint: Paint) {
        var cx = x
        for (c in text) {
            val g = glyph(c) ?: continue
            for (row in g.indices) for (col in g[row].indices) {
                if (g[row][col] == '1') {
                    val l = cx + col * px
                    val t = y + row * px
                    canvas.drawRect(l, t, l + px, t + px, paint)
                }
            }
            cx += (g.first().length + 1) * px
        }
    }

    /** Draws [text] horizontally centred on [centerX]. */
    fun drawCentered(canvas: Canvas, text: String, centerX: Float, y: Float, px: Float, paint: Paint) =
        draw(canvas, text, centerX - width(text, px) / 2, y, px, paint)
}
