package app.blokkies.ui.play

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import app.blokkies.ui.Strings
import app.blokkies.ui.formatTime
import app.blokkies.ui.theme.LocalChrome

/** Shown when the last letter is right: the time taken, then Next puzzle or Home. */
@Composable
fun SolvedDialog(seconds: Int, s: Strings, onNext: () -> Unit, onHome: () -> Unit, onDismiss: () -> Unit) {
    val c = LocalChrome.current
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.widthIn(max = 340.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.paper).padding(horizontal = 24.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(s.solvedTitle, fontSize = 44.sp, fontWeight = FontWeight.W800, color = c.ink, lineHeight = 46.sp)
            Text(s.solvedIn(formatTime(seconds)), color = Color(0xFF5B5F66))
            Button(
                onClick = onNext, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp), shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = c.hl, contentColor = c.ink),
            ) { Text(s.next, fontWeight = FontWeight.W800) }
            OutlinedButton(
                onClick = onHome, modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp), shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, Color(0xFFC8C4BB)), colors = ButtonDefaults.outlinedButtonColors(contentColor = c.ink),
            ) { Text(s.home, fontWeight = FontWeight.W600) }
        }
    }
}
