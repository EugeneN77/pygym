package app.blokkies.ui.play

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.key.utf16CodePoint
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import app.blokkies.data.Settings
import app.blokkies.ui.Strings
import app.blokkies.ui.formatTime
import app.blokkies.ui.theme.AppIcons
import app.blokkies.ui.theme.LocalChrome
import kotlinx.coroutines.delay

/** Solving one puzzle: top bar, clue bar, the page, the "Not right?" row and the keyboard. */
@Composable
fun PlayScreen(
    vm: PlayViewModel,
    settings: Settings,
    s: Strings,
    onSettings: ((Settings) -> Settings) -> Unit,
    onBack: () -> Unit,
    onNextPuzzle: () -> Unit,
) {
    val c = LocalChrome.current
    val ui by vm.state.collectAsState()
    val view = rememberPageViewState()
    val scope = rememberCoroutineScope()
    val focus = remember { FocusRequester() }
    var sheet by rememberSaveable { mutableStateOf(false) }
    var showSolved by rememberSaveable { mutableStateOf(false) }
    var prevSolved by remember { mutableStateOf<Boolean?>(null) }
    var toastText by remember { mutableStateOf<String?>(null) }
    var penHinted by remember { mutableStateOf(settings.penSeen) }

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle, vm) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) { delay(1000); vm.tick() }
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { vm.onPause() }
    BackHandler { vm.onPause(); onBack() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    LaunchedEffect(ui.revealId) {
        val p = ui.puzzle ?: return@LaunchedEffect
        val w = ui.word ?: return@LaunchedEffect
        view.reveal(scope, p, w, ui.cursor, ui.revealZoom)
    }
    LaunchedEffect(ui.toastId) {
        val t = ui.toast ?: return@LaunchedEffect
        toastText = toastText(t, s)
        delay(2800)
        toastText = null
    }
    LaunchedEffect(ui.puzzle, ui.solved) {
        if (ui.puzzle == null) return@LaunchedEffect
        val was = prevSolved
        prevSolved = ui.solved
        if (was == false && ui.solved) { delay(400); showSolved = true }
    }

    Column(
        Modifier.fillMaxSize().background(c.desk)
            .focusRequester(focus).focusable()
            .onPreviewKeyEvent { onKey(it, vm) },
    ) {
        TopBar(s.playTitle(vm.spec), ui.seconds, ui.canReveal, s,
            onBack = { vm.onPause(); onBack() },
            onCheck = vm::onCheck, onRevealLetter = vm::onRevealLetter, onRevealWord = vm::onRevealWord, onClear = vm::onClear,
        )
        val p = ui.puzzle
        Box(Modifier.weight(1f).fillMaxWidth().testTag("page")) {
            if (p == null) CircularProgressIndicator(Modifier.align(Alignment.Center), color = c.hl)
            else PageCanvas(
                ui = ui, title = s.pageTitle(vm.spec), colors = c.page, fingerWrites = settings.fingerWrites, view = view,
                onTap = vm::onTapAt, onInkStart = vm::onInkStart, onInkMove = vm::onInkMove, onInkEnd = vm::onInkEnd,
                onInkCancel = vm::onInkCancel,
                onPen = {
                    if (!penHinted) {
                        penHinted = true
                        vm.onPenFound()
                        onSettings { it.copy(penSeen = true) }
                    }
                },
            )
            toastText?.let {
                Text(
                    it, color = Color.White, fontSize = 15.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.align(Alignment.BottomCenter).padding(12.dp)
                        .clip(RoundedCornerShape(10.dp)).background(Color(0xFF0C0D0E)).padding(horizontal = 16.dp, vertical = 12.dp),
                )
            }
        }
        // The dock: everything for moving around sits here, by the thumbs and the keyboard.
        if (ui.chips.isNotEmpty()) Chips(ui.chips, s, vm::onChip)
        else ToolRow(
            s, fingerWrites = settings.fingerWrites, keyboardOn = settings.keyboardShown,
            onPen = {
                val on = !settings.fingerWrites
                onSettings { it.copy(fingerWrites = on) }
                vm.onFingerToggled(on)
            },
            onKeyboard = { onSettings { it.copy(keyboardShown = !it.keyboardShown) } },
            onClues = { sheet = true },
            onZoomOut = { view.zoomBy(scope, 1 / 1.5f) }, onFit = { view.fit(scope) }, onZoomIn = { view.zoomBy(scope, 1.5f) },
        )
        if (p != null) ClueBar(p.style, ui.word, s, onPrev = { vm.onNextWord(-1) }, onNext = { vm.onNextWord(1) }, onOpen = { sheet = true })
        if (settings.keyboardShown) LetterKeyboard(onKey = vm::onType, onDelete = vm::onBackspace, deleteLabel = s.delete)
        else Spacer(Modifier.navigationBarsPadding())
    }

    val p = ui.puzzle
    if (sheet && p != null) ClueSheet(p, ui.entries, ui.word, s, onPick = { sheet = false; vm.onSelect(it) }, onDismiss = { sheet = false })
    if (showSolved) SolvedDialog(
        ui.seconds, s,
        onNext = { showSolved = false; onNextPuzzle() },
        onHome = { showSolved = false; vm.onPause(); onBack() },
        onDismiss = { showSolved = false },
    )
}

private fun toastText(t: Toast, s: Strings) = when (t) {
    Toast.Given -> s.given
    Toast.WriteInSquare -> s.writeInSquare
    Toast.AllRight -> s.allRight
    is Toast.Wrong -> s.wrongN(t.n)
    Toast.PenHello -> s.penHello
    is Toast.Finger -> if (t.on) s.fingerOn else s.fingerOff
}

/** A hardware keyboard: letters, Backspace, arrows, Tab (next clue) and Space (turn). */
private fun onKey(e: KeyEvent, vm: PlayViewModel): Boolean {
    if (e.type != KeyEventType.KeyDown || e.isCtrlPressed || e.isMetaPressed || e.isAltPressed) return false
    val ch = e.utf16CodePoint.toChar().uppercaseChar()
    when {
        ch in 'A'..'Z' -> vm.onType(ch)
        e.key == Key.Backspace -> vm.onBackspace()
        e.key == Key.DirectionRight -> vm.onMove(0, 1)
        e.key == Key.DirectionLeft -> vm.onMove(0, -1)
        e.key == Key.DirectionDown -> vm.onMove(1, 0)
        e.key == Key.DirectionUp -> vm.onMove(-1, 0)
        e.key == Key.Tab -> vm.onNextWord(if (e.isShiftPressed) -1 else 1)
        e.key == Key.Spacebar -> vm.onToggleDirection()
        else -> return false
    }
    return true
}

@Composable
private fun TopBar(
    title: String, seconds: Int, canReveal: Boolean, s: Strings,
    onBack: () -> Unit, onCheck: () -> Unit, onRevealLetter: () -> Unit, onRevealWord: () -> Unit, onClear: () -> Unit,
) {
    val c = LocalChrome.current
    var menu by remember { mutableStateOf(false) }
    var clearArmed by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().background(c.bar).statusBarsPadding().padding(horizontal = 2.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack) { Icon(AppIcons.back, s.back, tint = c.text) }
        Text(
            title, color = c.text, fontWeight = FontWeight.W600, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).padding(start = 4.dp),
        )
        Text(formatTime(seconds), color = c.dim, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 8.dp))
        Box {
            IconButton(onClick = { clearArmed = false; menu = true }) { Icon(AppIcons.menu, s.menu, tint = c.text) }
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = c.paper, shape = RoundedCornerShape(12.dp)) {
                @Composable
                fun item(text: String, keepOpen: Boolean = false, f: () -> Unit) = DropdownMenuItem(
                    text = { Text(text, color = c.ink, fontWeight = FontWeight.W600) },
                    onClick = { if (!keepOpen) menu = false; f() },
                    modifier = Modifier.widthIn(min = 220.dp),
                )
                item(s.check, f = onCheck)
                if (canReveal) {
                    item(s.revealLetter, f = onRevealLetter)
                    item(s.revealWord, f = onRevealWord)
                }
                item(if (clearArmed) s.clearSure else s.clear, keepOpen = !clearArmed) {
                    if (clearArmed) onClear() else clearArmed = true
                }
            }
        }
    }
}

/** Pen and keyboard switches, the clue list, and zoom: one row right above the clue. */
@Composable
private fun ToolRow(
    s: Strings, fingerWrites: Boolean, keyboardOn: Boolean,
    onPen: () -> Unit, onKeyboard: () -> Unit, onClues: () -> Unit,
    onZoomOut: () -> Unit, onFit: () -> Unit, onZoomIn: () -> Unit,
) {
    val c = LocalChrome.current
    Row(
        Modifier.fillMaxWidth().height(DOCK_ROW).background(c.bar).padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Tool(AppIcons.pen, s.pen, on = fingerWrites, onClick = onPen)
        Tool(AppIcons.keyboard, s.keyboard, on = keyboardOn, onClick = onKeyboard)
        Row(
            Modifier.weight(1f).height(44.dp).padding(horizontal = 4.dp).clip(RoundedCornerShape(10.dp)).background(c.key)
                .clickable(onClick = onClues),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center,
        ) {
            Icon(AppIcons.list, s.clues, tint = c.text, modifier = Modifier.size(20.dp))
            Text(
                s.clues, color = c.text, fontSize = 15.sp, fontWeight = FontWeight.W600, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(start = 6.dp).clearAndSetSemantics { },
            )
        }
        Tool(AppIcons.zoomOut, s.zoomOut, onClick = onZoomOut)
        Tool(AppIcons.fit, s.wholePage, onClick = onFit)
        Tool(AppIcons.zoomIn, s.zoomIn, onClick = onZoomIn)
    }
}

@Composable
private fun Tool(icon: ImageVector, label: String, on: Boolean = false, onClick: () -> Unit) {
    val c = LocalChrome.current
    Box(
        Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.hl else c.key).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, label, tint = if (on) c.ink else c.text, modifier = Modifier.size(22.dp)) }
}

@Composable
private fun Chips(chips: List<Char>, s: Strings, onChip: (Char) -> Unit) {
    val c = LocalChrome.current
    Row(
        Modifier.fillMaxWidth().height(DOCK_ROW).background(c.bar).horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(s.notRight, color = c.dim, fontSize = 13.sp, modifier = Modifier.padding(end = 4.dp))
        for (ch in chips) Box(
            Modifier.sizeIn(minWidth = 44.dp, minHeight = 44.dp).clip(RoundedCornerShape(10.dp)).background(c.paper).clickable { onChip(ch) },
            contentAlignment = Alignment.Center,
        ) { Text(ch.toString(), color = c.ink, fontWeight = FontWeight.W800, fontSize = 20.sp) }
    }
}

private val DOCK_ROW = 52.dp
