package app.blokkies.ui.play

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.blokkies.ui.theme.AppIcons
import app.blokkies.ui.theme.LocalChrome

/** A–Z in QWERTY order, previous and next clue, and Delete. Keys act on press, like a real keyboard. */
@Composable
fun LetterKeyboard(
    onKey: (Char) -> Unit, onDelete: () -> Unit, onPrev: () -> Unit, onNext: () -> Unit,
    deleteLabel: String, prevLabel: String, nextLabel: String, modifier: Modifier = Modifier,
) {
    val c = LocalChrome.current
    Column(
        modifier.fillMaxWidth().background(c.bar).navigationBarsPadding().padding(start = 4.dp, end = 4.dp, top = 6.dp, bottom = 8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        for (row in listOf("QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM")) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally)) {
                val last = row.length == 7
                if (last) Key(prevLabel, dark = true, onPress = onPrev) {
                    Icon(AppIcons.back, contentDescription = null, tint = it, modifier = Modifier.size(24.dp))
                }
                for (k in row) Key(k.toString(), onPress = { onKey(k) }) {
                    Text(k.toString(), fontWeight = FontWeight.W600, fontSize = 19.sp, color = it)
                }
                if (last) {
                    Key(nextLabel, dark = true, onPress = onNext) {
                        Icon(AppIcons.forward, contentDescription = null, tint = it, modifier = Modifier.size(24.dp))
                    }
                    Key(deleteLabel, wide = true, onPress = onDelete) {
                        Icon(AppIcons.delete, contentDescription = null, tint = it, modifier = Modifier.size(22.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun RowScope.Key(
    label: String,
    wide: Boolean = false,
    dark: Boolean = false,
    onPress: () -> Unit,
    content: @Composable (androidx.compose.ui.graphics.Color) -> Unit,
) {
    val c = LocalChrome.current
    var down by remember { mutableStateOf(false) }
    Box(
        Modifier
            .weight(if (wide) 1.5f else 1f)
            .widthIn(max = if (wide) 84.dp else 58.dp)
            .height(46.dp)
            .clip(RoundedCornerShape(7.dp))
            .background(if (down) c.hl else if (dark) c.bar else c.key)
            .then(if (dark && !down) Modifier.border(1.dp, c.key, RoundedCornerShape(7.dp)) else Modifier)
            .pointerInput(onPress) {
                detectTapGestures(onPress = {
                    down = true
                    onPress()
                    tryAwaitRelease()
                    down = false
                })
            }
            .semantics {
                role = Role.Button
                contentDescription = label
                onClick { onPress(); true }
            },
        contentAlignment = Alignment.Center,
    ) { content(if (down) c.ink else c.text) }
}
