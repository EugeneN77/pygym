package app.blokkies.ui.home

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.blokkies.data.Progress
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.ui.Strings
import app.blokkies.ui.theme.AppIcons
import app.blokkies.ui.theme.LocalChrome
import java.time.Clock
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import kotlin.random.Random

/** Today's puzzle, a new endless puzzle, and the endless puzzles to continue. */
@Composable
fun HomeScreen(
    ui: HomeUi, s: Strings, clock: Clock, source: PuzzleSource, progressOf: (String) -> Progress?,
    onPlay: (PuzzleSpec) -> Unit, onSettings: () -> Unit,
) {
    val c = LocalChrome.current
    val today = ui.todaySpec
    val styleLine = "${s.styleName(today.style)} · ${s.diffName(today.difficulty)}"
    Box(Modifier.fillMaxSize().background(c.desk), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier.widthIn(max = 760.dp).fillMaxWidth().safeDrawingPadding().verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(22.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Blokkies", color = c.text, fontSize = 46.sp, fontWeight = FontWeight.W800, lineHeight = 48.sp)
                Box(
                    Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)).border(BorderStroke(1.dp, Color(0xFF5A5E65)), RoundedCornerShape(10.dp))
                        .clickable(onClick = onSettings),
                    contentAlignment = Alignment.Center,
                ) { Icon(AppIcons.settings, s.settings, tint = c.text) }
            }
            Column {
                H2(s.today)
                Text(
                    LocalDate.now(clock).format(DateTimeFormatter.ofPattern("EEEE d MMMM yyyy", s.locale)).replaceFirstChar { it.uppercase(s.locale) },
                    color = c.dim, fontSize = 13.sp,
                )
            }
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper).clickable { onPlay(today) }.padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically,
            ) {
                PageThumbnail(today, source, s.pageTitle(today), progressOf, Modifier.weight(2f))
                Column(Modifier.weight(3f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(styleLine, color = c.ink, fontSize = 20.sp, fontWeight = FontWeight.W800, lineHeight = 23.sp)
                    Text(ui.todayStatus.text(s), color = Color(0xFF5B5F66), fontSize = 13.sp)
                    Text(
                        s.play, color = Color.White, fontWeight = FontWeight.W800,
                        modifier = Modifier.padding(top = 6.dp).clip(RoundedCornerShape(8.dp)).background(c.ink).padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
            }
            Column {
                H2(s.endless)
                Text(s.endlessSub, color = c.dim, fontSize = 13.sp)
            }
            Column(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).background(c.hl)
                    .clickable { onPlay(PuzzleSpec(today.lang, today.style, today.difficulty, number = Random.nextInt(1, 100_000))) }
                    .padding(horizontal = 12.dp, vertical = 14.dp),
            ) {
                Text(s.newPuzzle, color = c.ink, fontWeight = FontWeight.W800, lineHeight = 19.sp)
                Text(styleLine, color = c.ink, fontSize = 13.sp, lineHeight = 16.sp)
            }
            if (ui.continueList.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                H2(s.recent)
                for (item in ui.continueList) Row(
                    Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(10.dp)).background(c.bar)
                        .clickable { onPlay(item.spec) }.padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(s.puzzleN(item.spec.number!!), color = c.text)
                    Text(item.status.text(s), color = c.dim, fontSize = 13.sp)
                }
            }
        }
    }
}

@Composable
internal fun H2(text: String, modifier: Modifier = Modifier) =
    Text(text, color = LocalChrome.current.text, fontSize = 20.sp, fontWeight = FontWeight.W800, lineHeight = 26.sp, modifier = modifier)
