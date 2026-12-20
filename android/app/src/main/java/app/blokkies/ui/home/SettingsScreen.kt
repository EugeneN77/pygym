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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import app.blokkies.data.Settings
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.ui.Strings
import app.blokkies.ui.theme.AppIcons
import app.blokkies.ui.theme.LocalChrome
import java.time.Clock

/** Language, puzzle style and difficulty. Every change is saved straight away. */
@Composable
fun SettingsScreen(
    settings: Settings, s: Strings, clock: Clock, source: PuzzleSource, handwritingReady: Boolean,
    onChange: ((Settings) -> Settings) -> Unit, onBack: () -> Unit, progressOf: (String) -> Progress? = { null },
) {
    val c = LocalChrome.current
    val lang = settings.lang ?: Lang.EN
    Column(Modifier.fillMaxSize().background(c.desk)) {
        Row(
            Modifier.fillMaxWidth().background(c.bar).statusBarsPadding().padding(horizontal = 6.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) { Icon(AppIcons.back, s.back, tint = c.text) }
            Text(s.settings, color = c.text, fontWeight = FontWeight.W600, fontSize = 15.sp, modifier = Modifier.padding(start = 4.dp))
        }
        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            Column(
                Modifier.widthIn(max = 760.dp).fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding()
                    .padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                H2(s.language, Modifier.padding(top = 10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    for (l in Lang.entries) Option(
                        title = Strings.of(l).langName, sub = null, on = l == lang, modifier = Modifier.weight(1f),
                    ) { onChange { it.copy(lang = l) } }
                }
                H2(s.style, Modifier.padding(top = 10.dp))
                StyleCards(s, lang, settings.difficulty, clock, source, progressOf, selected = settings.style, onPick = { st -> onChange { it.copy(style = st) } })
                H2(s.difficulty, Modifier.padding(top = 10.dp))
                for (d in Difficulty.entries) Option(s.diffName(d), s.diffDesc(d), on = d == settings.difficulty, modifier = Modifier.fillMaxWidth()) {
                    onChange { it.copy(difficulty = d) }
                }
                Text(s.saved, color = c.dim, fontSize = 13.sp)
                Text(
                    "${s.handwriting}: ${if (handwritingReady) s.handwritingReady else s.handwritingBasic}",
                    color = c.dim, fontSize = 13.sp,
                )
                Text(s.licences, color = c.dim, fontSize = 13.sp)
            }
        }
    }
}

/** A choice with a round marker; the chosen one turns to paper with a yellow dot. */
@Composable
private fun Option(title: String, sub: String?, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = LocalChrome.current
    val fg = if (on) c.ink else c.text
    Row(
        modifier.heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.paper else Color.Transparent)
            .border(2.dp, if (on) c.paper else Color(0xFF4A4E55), RoundedCornerShape(10.dp))
            .clickable(onClick = onClick).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = fg, fontWeight = FontWeight.W800, fontSize = 18.sp, lineHeight = 22.sp)
            if (sub != null) Text(sub, color = fg.copy(alpha = 0.8f), fontSize = 14.sp, lineHeight = 19.sp)
        }
        Box(
            Modifier.size(20.dp).clip(CircleShape).border(2.dp, if (on) c.hl else fg, CircleShape).background(if (on) c.paper else Color.Transparent),
            contentAlignment = Alignment.Center,
        ) { if (on) Box(Modifier.size(12.dp).clip(CircleShape).background(c.hl)) }
    }
}
