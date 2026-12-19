package com.example.ironlotus

/** 3x5 pixel font (M, N, W wider). Rows use '1' for a lit pixel. */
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
        '.' to "0 0 0 0 1", '!' to "1 1 1 0 1", ':' to "0 1 0 1 0",
        '\'' to "1 1 0 0 0", '/' to "001 001 010 100 100", 'x' to "000 101 010 101 000",
    ).mapValues { it.value.split(' ') }

    private fun glyph(c: Char): List<String>? = glyphs[c] ?: glyphs[c.uppercaseChar()]

    fun width(text: String, scale: Int = 1): Int {
        if (text.isEmpty()) return 0
        return (text.sumOf { glyph(it)?.first()?.length ?: 0 } + text.length - 1) * scale
    }

    /** Draws [text] with its top-left at ([x], [y]); [shadow] (if not 0) is drawn one scaled pixel down-right. */
    fun draw(pix: Pix, text: String, x: Int, y: Int, scale: Int, color: Int, shadow: Int = 0) {
        if (shadow != 0) draw(pix, text, x + scale.coerceAtMost(2), y + scale.coerceAtMost(2), scale, shadow, 0)
        var cx = x
        for (c in text) {
            val g = glyph(c) ?: continue
            for (row in g.indices) for (col in g[row].indices) {
                if (g[row][col] == '1') pix.fill(cx + col * scale, y + row * scale, scale, scale, color)
            }
            cx += (g.first().length + 1) * scale
        }
    }

    fun drawCentered(pix: Pix, text: String, cx: Int, y: Int, scale: Int, color: Int, shadow: Int = 0) =
        draw(pix, text, cx - width(text, scale) / 2, y, scale, color, shadow)

    fun drawRight(pix: Pix, text: String, right: Int, y: Int, scale: Int, color: Int, shadow: Int = 0) =
        draw(pix, text, right - width(text, scale), y, scale, color, shadow)
}
