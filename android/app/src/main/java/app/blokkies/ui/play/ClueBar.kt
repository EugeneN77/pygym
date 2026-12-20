package app.blokkies.ui.play

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.Word
import app.blokkies.ui.Strings
import app.blokkies.ui.theme.AppIcons
import app.blokkies.ui.theme.LocalChrome

/** The current clue in a yellow bar, with previous and next clue buttons. Tap the clue for the full list. */
@Composable
fun ClueBar(style: Style, word: Word?, s: Strings, onPrev: () -> Unit, onNext: () -> Unit, onOpen: () -> Unit) {
    val c = LocalChrome.current
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).height(IntrinsicSize.Min).background(c.hl)) {
        Arrow(AppIcons.back, s.prevClue, onPrev)
        Column(
            Modifier.weight(1f).fillMaxHeight().clickable(onClick = onOpen).padding(horizontal = 4.dp, vertical = 6.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
        ) {
            if (word != null) {
                val dir = if (word.down) s.down else s.across
                val label = if (style == Style.ARROW) "${if (word.down) "↓" else "→"} $dir · ${s.letters(word.length)}" else "${word.number} $dir"
                Text(label, color = Color(0xFF5A4B00), fontSize = 13.sp, fontWeight = FontWeight.W600, lineHeight = 16.sp)
                Text(
                    if (style == Style.ARROW) word.clue else "${word.clue} (${word.length})",
                    color = c.ink, fontSize = 16.sp, fontWeight = FontWeight.W600, lineHeight = 20.sp,
                )
            }
        }
        Arrow(AppIcons.forward, s.nextClue, onNext)
    }
}

@Composable
private fun Arrow(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, onClick: () -> Unit) {
    // A darker tile so the arrows read as buttons, not decoration.
    Box(
        Modifier.width(52.dp).fillMaxHeight().background(Color(0x24000000)).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = label, tint = LocalChrome.current.ink, modifier = Modifier.size(30.dp))
    }
}
