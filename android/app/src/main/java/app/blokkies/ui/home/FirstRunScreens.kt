package app.blokkies.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.blokkies.data.Progress
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.ui.Strings
import app.blokkies.ui.theme.LocalChrome
import java.time.Clock

/** First run, step 1: the logo and a choice of English or Afrikaans (in both languages). */
@Composable
fun LanguageScreen(onPick: (Lang) -> Unit) {
    val c = LocalChrome.current
    Column(
        Modifier.fillMaxSize().background(c.desk).safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(28.dp, Alignment.CenterVertically),
    ) {
        Logo()
        Text("Blokkies", color = c.text, fontSize = 52.sp, fontWeight = FontWeight.W800, lineHeight = 55.sp)
        Text("Choose your language · Kies jou taal", color = c.dim, fontSize = 17.sp, textAlign = TextAlign.Center)
        Column(Modifier.widthIn(max = 340.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            LangButton("English", "Crossword puzzles in English") { onPick(Lang.EN) }
            LangButton("Afrikaans", "Blokkiesraaisels in Afrikaans") { onPick(Lang.AF) }
        }
    }
}

/** BLOKKIES across, with PEN crossing it: the app in three rows of squares. */
@Composable
private fun Logo() {
    val c = LocalChrome.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        for (r in 0 until 3) Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            for (col in 0 until 8) {
                val ch = when {
                    r == 1 -> "BLOKKIES"[col].toString()
                    col == 6 -> if (r == 0) "P" else "N"
                    else -> ""
                }
                Box(
                    Modifier.size(34.dp).background(if (ch.isEmpty()) Color.Transparent else if (r == 1 && col == 6) c.hl else c.paper),
                    contentAlignment = Alignment.Center,
                ) { if (ch.isNotEmpty()) Text(ch, color = c.ink, fontSize = 20.sp, fontWeight = FontWeight.W800) }
            }
        }
    }
}

@Composable
private fun LangButton(name: String, sub: String, onClick: () -> Unit) {
    val c = LocalChrome.current
    Column(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).clip(RoundedCornerShape(10.dp)).background(c.paper).clickable(onClick = onClick).padding(18.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(name, color = c.ink, fontSize = 22.sp, fontWeight = FontWeight.W800)
        Text(sub, color = Color(0xFF555555), fontSize = 14.sp)
    }
}

/** First run, step 2: pick a style from live previews of today's puzzle. */
@Composable
fun StylePickScreen(
    s: Strings, lang: Lang, difficulty: Difficulty, clock: Clock, source: PuzzleSource,
    progressOf: (String) -> Progress? = { null }, onPick: (Style) -> Unit,
) {
    val c = LocalChrome.current
    Column(
        Modifier.fillMaxSize().background(c.desk).safeDrawingPadding().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterVertically),
    ) {
        Text(s.pickStyle, color = c.text, fontSize = 34.sp, fontWeight = FontWeight.W800, lineHeight = 36.sp, textAlign = TextAlign.Center)
        Text(s.pickStyleSub, color = c.dim, textAlign = TextAlign.Center)
        StyleCards(s, lang, difficulty, clock, source, progressOf, selected = null, onPick = onPick, modifier = Modifier.widthIn(max = 560.dp))
    }
}

/** Two cards, one per style, each with a preview of today's page. */
@Composable
fun StyleCards(
    s: Strings, lang: Lang, difficulty: Difficulty, clock: Clock, source: PuzzleSource,
    progressOf: (String) -> Progress?, selected: Style?, onPick: (Style) -> Unit, modifier: Modifier = Modifier,
) {
    val c = LocalChrome.current
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        for (style in Style.entries) {
            val spec = PuzzleSpec.daily(lang, style, difficulty, clock)
            val on = style == selected
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).background(c.paper)
                    .border(if (on) 4.dp else 0.dp, if (on) c.hl else Color.Transparent, RoundedCornerShape(8.dp))
                    .clickable { onPick(style) }.padding(start = 10.dp, end = 10.dp, top = 10.dp, bottom = 14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                PageThumbnail(spec, source, s.pageTitle(spec), progressOf)
                Text(s.styleName(style), color = c.ink, fontWeight = FontWeight.W800, fontSize = 16.sp, lineHeight = 19.sp)
                Text(s.styleDesc(style), color = Color(0xFF5B5F66), fontSize = 13.sp, lineHeight = 17.sp)
                if (on) Text(
                    "✓", color = c.ink, fontWeight = FontWeight.W800, fontSize = 13.sp,
                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(c.hl).padding(horizontal = 8.dp, vertical = 2.dp),
                )
            }
        }
    }
}
