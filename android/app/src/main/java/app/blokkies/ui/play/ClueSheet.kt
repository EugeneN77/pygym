package app.blokkies.ui.play

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.Word
import app.blokkies.ui.Strings
import app.blokkies.ui.theme.LocalChrome

/** Every clue, Across then Down. Finished answers are struck through; tap one to go there. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClueSheet(p: Puzzle, entries: CharArray, current: Word?, s: Strings, onPick: (Word) -> Unit, onDismiss: () -> Unit) {
    val c = LocalChrome.current
    val arrow = p.style == Style.ARROW
    val across = p.words.filter { !it.down }.sortedBy { it.number }
    val down = p.words.filter { it.down }.sortedBy { it.number }
    val rows: List<Any> = listOf(s.across) + across + listOf(s.down) + down
    val list = rememberLazyListState()
    LaunchedEffect(Unit) { current?.let { rows.indexOf(it) }?.takeIf { it > 2 }?.let { list.scrollToItem(it - 2) } }
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = c.paper, contentColor = c.ink) {
        LazyColumn(state = list, modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp)) {
            items(rows) { row ->
                when (row) {
                    is String -> Text(row, fontSize = 20.sp, fontWeight = FontWeight.W800, color = c.ink, modifier = Modifier.padding(vertical = 8.dp))
                    is Word -> {
                        val done = p.cellsOf(row).all { entries[it] != ' ' }
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 44.dp)
                                .background(if (row == current) Color(0xFFFFF1A6) else Color.Transparent)
                                .clickable { onPick(row) }.padding(horizontal = 6.dp, vertical = 8.dp),
                        ) {
                            val tint = if (done) Color(0xFF8A8D92) else c.ink
                            Text(if (arrow) (if (row.down) "↓" else "→") else row.number.toString(), fontWeight = FontWeight.W800, color = tint, modifier = Modifier.widthIn(min = 36.dp))
                            Text(
                                "${row.clue} (${row.length})", color = tint, lineHeight = 21.sp,
                                textDecoration = if (done) TextDecoration.LineThrough else null,
                            )
                        }
                    }
                }
            }
        }
    }
}
