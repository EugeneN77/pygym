package app.blokkies.ui.page

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.sp
import app.blokkies.ink.Stroke as InkStroke
import app.blokkies.puzzle.CellType
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.Style
import app.blokkies.ui.page.Page.GX
import app.blokkies.ui.page.Page.GY
import app.blokkies.ui.page.Page.H
import app.blokkies.ui.page.Page.S
import app.blokkies.ui.page.Page.W
import app.blokkies.ui.theme.AppFonts

/** What to show on the page besides the puzzle itself. */
data class PageDrawState(
    val entries: CharArray? = null,
    val cursor: Int = -1,
    val wordCells: Set<Int> = emptySet(),
    val wordId: Int = -1,
    val wrong: Set<Int> = emptySet(),
    val title: String = "",
    val ink: List<InkStroke> = emptyList(),
    val colors: PageColors = PageColors.light,
)

/**
 * Draws the A4 page in world units (call inside a transform). [measurer] must use a density
 * of 1, so a text size of 24 means 24 world units. Text layouts are cached.
 */
class PageRenderer(private val measurer: TextMeasurer) {
    private val letter = TextStyle(fontFamily = AppFonts.franklin, fontWeight = FontWeight.W600, fontSize = 24.sp)
    private val givenLetter = letter.copy(fontWeight = FontWeight.W400)
    private val numStyle = TextStyle(fontFamily = AppFonts.franklin, fontWeight = FontWeight.W600, fontSize = 10.sp)
    private val head = TextStyle(fontFamily = AppFonts.franklin, fontWeight = FontWeight.W800, fontSize = 22.sp)
    private val titleStyle = TextStyle(fontFamily = AppFonts.franklin, fontWeight = FontWeight.W600, fontSize = 13.sp)
    private val small = HashMap<Pair<String, TextStyle>, TextLayoutResult>()
    private val clues = HashMap<String, TextLayoutResult>()

    private fun text(s: String, style: TextStyle) = small.getOrPut(s to style) { measurer.measure(s, style) }

    /** Clue text is laid out [K] times larger and drawn scaled down, so tiny text spaces evenly. */
    private fun clueLayout(clue: String, h: Float): TextLayoutResult = clues.getOrPut("$clue|$h") {
        val w = (S - 4) * K
        var size = 9f
        while (true) {
            val style = TextStyle(
                fontFamily = AppFonts.narrow, fontWeight = FontWeight.W600, fontSize = (size * K).sp,
                lineHeight = (size * K * 1.06f).sp, textAlign = TextAlign.Center,
            )
            val wordsFit = clue.split(' ').all { measurer.measure(it, style).size.width <= w }
            val res = measurer.measure(clue, style, constraints = Constraints(maxWidth = w.toInt()))
            if ((wordsFit && res.size.height <= (h - 2) * K) || size <= 4f) return@getOrPut res
            size -= 0.5f
        }
        @Suppress("UNREACHABLE_CODE") throw IllegalStateException()
    }

    fun draw(scope: DrawScope, p: Puzzle, s: PageDrawState, shadow: Boolean = false) = with(scope) {
        val c = s.colors
        val arrow = p.style == Style.ARROW
        if (shadow) drawRect(Color.Black.copy(alpha = 0.35f), Offset(5f, 8f), Size(W, H))
        drawRect(c.paper, Offset.Zero, Size(W, H))
        drawBaseline(text("Blokkies", head), GX, 44f, c.ink)
        if (s.title.isNotEmpty()) {
            val t = text(s.title, titleStyle)
            drawBaseline(t, GX + p.cols * S - t.size.width, 44f, c.ink)
        }
        for (r in 0 until p.rows) for (col in 0 until p.cols) {
            val i = r * p.cols + col
            val x = GX + col * S
            val y = GY + r * S
            when {
                p.type[i] == CellType.LETTER -> {
                    val bad = i in s.wrong
                    val bg = when {
                        i == s.cursor -> c.cur
                        i in s.wordCells -> c.hi
                        bad -> c.badBg
                        else -> c.paper
                    }
                    drawRect(bg, Offset(x, y), Size(S, S))
                    if (!arrow && p.number[i] > 0) drawBaseline(text(p.number[i].toString(), numStyle), x + 3f, y + 11f, c.num)
                    val ch = s.entries?.get(i) ?: ' '
                    if (ch != ' ') {
                        val given = p.given[i]
                        val t = text(ch.toString(), if (given) givenLetter else letter)
                        drawBaseline(t, x + S / 2 - t.size.width / 2f, y + if (arrow) 29f else 31f, if (bad) c.bad else if (given) c.given else c.ink)
                        if (bad) drawLine(c.bad, Offset(x + 6, y + S - 6), Offset(x + S - 6, y + 6), strokeWidth = 1.5f)
                    }
                }
                arrow && p.type[i] == CellType.CLUE -> {
                    drawRect(c.clue, Offset(x, y), Size(S, S))
                    drawClueCell(p, i, x, y, s)
                }
                else -> drawRect(if (arrow) c.fill else c.block, Offset(x, y), Size(S, S))
            }
        }
        val gridW = p.cols * S
        val gridH = p.rows * S
        for (r in 0..p.rows) drawLine(c.line, Offset(GX, GY + r * S), Offset(GX + gridW, GY + r * S), strokeWidth = 1f)
        for (col in 0..p.cols) drawLine(c.line, Offset(GX + col * S, GY), Offset(GX + col * S, GY + gridH), strokeWidth = 1f)
        drawRect(c.line, Offset(GX, GY), Size(gridW, gridH), style = Stroke(width = 2.5f))
        if (arrow) drawArrows(p, c)
        for (st in s.ink) {
            if (st.isEmpty()) continue
            val path = Path().apply {
                moveTo(st[0].x, st[0].y)
                if (st.size == 1) lineTo(st[0].x + 0.1f, st[0].y)
                for (pt in st) lineTo(pt.x, pt.y)
            }
            drawPath(path, c.pen, style = Stroke(width = 2.4f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }

    private fun DrawScope.drawBaseline(t: TextLayoutResult, x: Float, baseline: Float, color: Color) {
        drawText(t, color = color, topLeft = Offset(x, baseline - t.firstBaseline))
    }

    private fun DrawScope.drawClueCell(p: Puzzle, i: Int, x: Float, y: Float, s: PageDrawState) {
        val c = s.colors
        val a = p.clueAcross[i]
        val d = p.clueDown[i]
        val both = a >= 0 && d >= 0
        val parts = buildList {
            if (a >= 0) add(Triple(a, y, if (both) S / 2 else S))
            if (d >= 0) add(Triple(d, if (both) y + S / 2 else y, if (both) S / 2 else S))
        }
        clipRect(x, y, x + S, y + S) {
            for ((wid, yy, hh) in parts) {
                if (s.wordId == wid) drawRect(c.hi, Offset(x, yy), Size(S, hh))
                val t = clueLayout(p.words[wid].clue, hh)
                val th = t.size.height / K
                withTransform({
                    translate(x + 2f, yy + (hh - th) / 2)
                    scale(1f / K, 1f / K, Offset.Zero)
                }) { drawText(t, color = c.clueInk) }
            }
        }
        if (both) drawLine(c.line, Offset(x, y + S / 2), Offset(x + S, y + S / 2), strokeWidth = 0.7f)
    }

    private fun DrawScope.drawArrows(p: Puzzle, c: PageColors) {
        val path = Path()
        for (w in p.words) {
            val cr = w.row - if (w.down) 1 else 0
            val cc = w.col - if (w.down) 0 else 1
            val i = cr * p.cols + cc
            val both = p.clueAcross[i] >= 0 && p.clueDown[i] >= 0
            val x = GX + cc * S
            val y = GY + cr * S
            if (!w.down) {
                val cy = if (both) y + S / 4 else y + S / 2
                path.moveTo(x + S - 0.5f, cy - 4); path.lineTo(x + S + 5, cy); path.lineTo(x + S - 0.5f, cy + 4); path.close()
            } else {
                val cx = x + S / 2
                path.moveTo(cx - 4, y + S - 0.5f); path.lineTo(cx, y + S + 5); path.lineTo(cx + 4, y + S - 0.5f); path.close()
            }
        }
        drawPath(path, c.ink)
    }

    private companion object {
        const val K = 8f
    }
}
