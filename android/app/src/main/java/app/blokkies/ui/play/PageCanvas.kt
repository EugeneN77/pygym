package app.blokkies.ui.play

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.Word
import app.blokkies.ui.page.Action
import app.blokkies.ui.page.InputRouter
import app.blokkies.ui.page.PKind
import app.blokkies.ui.page.Page
import app.blokkies.ui.page.PageColors
import app.blokkies.ui.page.PageDrawState
import app.blokkies.ui.page.PageRenderer
import app.blokkies.ui.page.Phase
import app.blokkies.ui.page.PointerEv
import app.blokkies.ui.page.ViewTransform
import app.blokkies.ui.page.WRect
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/** Where the page sits on screen. Survives rotation; null until the canvas has a size. */
@Stable
class PageViewState(initial: ViewTransform?) {
    var transform by mutableStateOf(initial)
        private set
    private var vw = 0f
    private var vh = 0f
    private var anim: Job? = null

    val minScale get() = ViewTransform.fitScale(vw, vh) * 0.9f
    val maxScale get() = 220f / Page.S

    fun onSize(w: Float, h: Float) {
        val t = transform
        transform = if (t == null || vw == 0f) ViewTransform.fit(w, h) else t.pan((w - vw) / 2, (h - vh) / 2).clamp(w, h)
        vw = w; vh = h
    }

    fun stop() { anim?.cancel() }

    fun pan(dx: Float, dy: Float) { transform = transform?.pan(dx, dy)?.clamp(vw, vh) }

    fun zoomAt(f: Float, px: Float, py: Float) { transform = transform?.zoomAt(f, px, py, minScale, maxScale)?.clamp(vw, vh) }

    fun zoomBy(scope: CoroutineScope, f: Float) {
        val t = transform ?: return
        animateTo(scope, t.zoomAt(f, vw / 2, vh / 2, minScale, maxScale).clamp(vw, vh))
    }

    fun fit(scope: CoroutineScope) { if (vw > 0) animateTo(scope, ViewTransform.fit(vw, vh)) }

    /** Brings [word] on screen, zooming in first if the squares are too small to read. */
    fun reveal(scope: CoroutineScope, p: Puzzle, word: Word, cursor: Int, zoomIfSmall: Boolean) {
        val t = transform ?: return
        if (cursor < 0) return
        val arrow = p.style == Style.ARROW
        val target = if (zoomIfSmall && t.scale * Page.S < (if (arrow) 40f else 30f)) (if (arrow) 64f else 46f) / Page.S else null
        val cells = p.cellsOf(word).toMutableList()
        if (arrow) cells += (word.row - if (word.down) 1 else 0) * p.cols + word.col - if (word.down) 0 else 1
        var l = Float.MAX_VALUE; var top = Float.MAX_VALUE; var r = -Float.MAX_VALUE; var b = -Float.MAX_VALUE
        for (i in cells) {
            val x = Page.cellLeft(p, i); val y = Page.cellTop(p, i)
            l = min(l, x); top = min(top, y); r = max(r, x + Page.S); b = max(b, y + Page.S)
        }
        val cx = Page.cellLeft(p, cursor) + Page.S / 2
        val cy = Page.cellTop(p, cursor) + Page.S / 2
        val next = t.revealing(WRect(l, top, r, b), cx, cy, vw, vh, targetScale = target)
        if (abs(next.ox - t.ox) > 1 || abs(next.oy - t.oy) > 1 || next.scale != t.scale) animateTo(scope, next)
    }

    private fun animateTo(scope: CoroutineScope, target: ViewTransform) {
        val from = transform ?: return
        anim?.cancel()
        anim = scope.launch {
            val start = withFrameNanos { it }
            while (true) {
                val now = withFrameNanos { it }
                val k = min(1f, (now - start) / 200_000_000f)
                val e = 1 - (1 - k).pow(3)
                transform = ViewTransform(
                    from.scale + (target.scale - from.scale) * e,
                    from.ox + (target.ox - from.ox) * e,
                    from.oy + (target.oy - from.oy) * e,
                ).clamp(vw, vh)
                if (k >= 1f) break
            }
        }
    }

    companion object {
        val saver = Saver<PageViewState, List<Float>>(
            save = { s -> s.transform?.let { listOf(it.scale, it.ox, it.oy) } ?: emptyList() },
            restore = { l -> PageViewState(if (l.size == 3) ViewTransform(l[0], l[1], l[2]) else null) },
        )
    }
}

@Composable
fun rememberPageViewState() = rememberSaveable(saver = PageViewState.saver) { PageViewState(null) }

/** Page drawing and its gestures: the pen writes, fingers tap, pan and pinch, the wheel zooms. */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun PageCanvas(
    ui: PlayUi,
    title: String,
    colors: PageColors,
    fingerWrites: Boolean,
    view: PageViewState,
    onTap: (Float, Float) -> Unit,
    onInkStart: (Float, Float, Long) -> Unit,
    onInkMove: (Float, Float, Long) -> Unit,
    onInkEnd: (Float, Float, Long) -> Unit,
    onInkCancel: () -> Unit,
    onPen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val p = ui.puzzle ?: return
    val resolver = LocalFontFamilyResolver.current
    // Density 1: a text size of 24 is 24 page units, and the canvas transform does the zoom.
    val measurer = remember(resolver) { TextMeasurer(resolver, Density(1f, 1f), LayoutDirection.Ltr, 64) }
    val renderer = remember(measurer) { PageRenderer(measurer) }
    val router = remember { InputRouter(fingerWrites) }
    SideEffect { router.fingerWrites = fingerWrites }
    val cb by rememberUpdatedState(Callbacks(onTap, onInkStart, onInkMove, onInkEnd, onInkCancel, onPen))

    val draw = remember(ui, title, colors) {
        val w = ui.word
        PageDrawState(
            entries = ui.entries, cursor = ui.cursor, wordCells = w?.let { p.cellsOf(it).toSet() } ?: emptySet(),
            wordId = w?.id ?: -1, wrong = ui.wrong, title = title, ink = ui.ink, colors = colors,
        )
    }

    Canvas(
        modifier
            .fillMaxSize()
            .onSizeChanged { view.onSize(it.width.toFloat(), it.height.toFloat()) }
            .pointerInput(Unit) {
                awaitPointerEventScope {
                    while (true) {
                        val ev = awaitPointerEvent()
                        val t = view.transform ?: continue
                        if (ev.type == PointerEventType.Scroll) {
                            val c = ev.changes.first()
                            view.stop()
                            view.zoomAt(exp(-c.scrollDelta.y * 0.15f), c.position.x, c.position.y)
                            c.consume()
                            continue
                        }
                        for (c in ev.changes) {
                            val kind = when (c.type) {
                                PointerType.Stylus, PointerType.Eraser -> PKind.PEN
                                PointerType.Mouse -> PKind.MOUSE
                                else -> PKind.TOUCH
                            }
                            val phase = when {
                                c.pressed && !c.previousPressed -> Phase.DOWN
                                !c.pressed && c.previousPressed -> if (ev.type == PointerEventType.Release) Phase.UP else Phase.CANCEL
                                c.pressed -> Phase.MOVE
                                else -> Phase.HOVER
                            }
                            if (kind == PKind.PEN && phase == Phase.DOWN) cb.onPen()
                            // Fill in the points the system batched between frames, so ink stays smooth.
                            val points = if (phase == Phase.MOVE) c.historical.map { it.position to it.uptimeMillis } + (c.position to c.uptimeMillis)
                            else listOf(c.position to c.uptimeMillis)
                            for ((pos, time) in points) {
                                val actions = router.onEvent(PointerEv(c.id.value, kind, phase, pos.x, pos.y, time))
                                // Pan before pinch keeps the spot between the fingers under them.
                                for (a in actions.sortedBy { if (it is Action.Pinch) 1 else 0 }) handle(a, view, t, cb)
                            }
                            c.consume()
                        }
                    }
                }
            },
    ) {
        val t = view.transform ?: return@Canvas
        withTransform({
            translate(t.ox, t.oy)
            scale(t.scale, t.scale, Offset.Zero)
        }) { renderer.draw(this, p, draw, shadow = true) }
    }
}

private class Callbacks(
    val onTap: (Float, Float) -> Unit,
    val onInkStart: (Float, Float, Long) -> Unit,
    val onInkMove: (Float, Float, Long) -> Unit,
    val onInkEnd: (Float, Float, Long) -> Unit,
    val onInkCancel: () -> Unit,
    val onPen: () -> Unit,
)

private fun handle(a: Action, view: PageViewState, t0: ViewTransform, cb: Callbacks) {
    val t = view.transform ?: t0
    when (a) {
        is Action.InkStart -> { view.stop(); val (x, y) = t.toWorld(a.x, a.y); cb.onInkStart(x, y, a.t) }
        is Action.InkMove -> { val (x, y) = t.toWorld(a.x, a.y); cb.onInkMove(x, y, a.t) }
        is Action.InkEnd -> { val (x, y) = t.toWorld(a.x, a.y); cb.onInkEnd(x, y, a.t) }
        Action.InkCancel -> cb.onInkCancel()
        is Action.Tap -> { val (x, y) = t.toWorld(a.x, a.y); cb.onTap(x, y) }
        is Action.Pan -> { view.stop(); view.pan(a.dx, a.dy) }
        is Action.Pinch -> { view.stop(); view.zoomAt(a.factor, a.cx, a.cy) }
    }
}

