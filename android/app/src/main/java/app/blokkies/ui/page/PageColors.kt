package app.blokkies.ui.page

import androidx.compose.ui.graphics.Color

/** Page colours, as in the prototype: white paper, highlighter yellow, red for mistakes. */
data class PageColors(
    val paper: Color, val ink: Color, val line: Color, val block: Color, val hi: Color, val cur: Color,
    val clue: Color, val clueInk: Color, val fill: Color, val bad: Color, val badBg: Color, val num: Color,
    val pen: Color, val given: Color,
) {
    companion object {
        val light = PageColors(
            paper = Color(0xFFFFFFFF), ink = Color(0xFF15171A), line = Color(0xFF2A2C30), block = Color(0xFF17191C),
            hi = Color(0xFFFFF1A6), cur = Color(0xFFFFD60A), clue = Color(0xFFEBE7DE), clueInk = Color(0xFF202328),
            fill = Color(0xFFD6D1C6), bad = Color(0xFFD62839), badBg = Color(0xFFFFE0E3), num = Color(0xFF3A3D42),
            pen = Color(0xFF1F4FD8), given = Color(0xFF7A7E85),
        )
        val dark = PageColors(
            paper = Color(0xFFE6E3DC), ink = Color(0xFF121315), line = Color(0xFF2A2C30), block = Color(0xFF121315),
            hi = Color(0xFFF0DC80), cur = Color(0xFFF5C400), clue = Color(0xFFD4CFC4), clueInk = Color(0xFF1B1D21),
            fill = Color(0xFFB9B3A6), bad = Color(0xFFB81F2E), badBg = Color(0xFFF1C6CA), num = Color(0xFF33363B),
            pen = Color(0xFF1C46C4), given = Color(0xFF6C7077),
        )
    }
}
