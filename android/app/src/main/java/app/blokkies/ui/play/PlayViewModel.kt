package app.blokkies.ui.play

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.blokkies.data.Progress
import app.blokkies.data.ProgressStore
import app.blokkies.data.RecentStore
import app.blokkies.game.Game
import app.blokkies.ink.Pt
import app.blokkies.ink.Recogniser
import app.blokkies.ink.Stroke
import app.blokkies.ink.inkTarget
import app.blokkies.ink.isTap
import app.blokkies.puzzle.CellType
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import app.blokkies.puzzle.Word
import app.blokkies.ui.page.Page
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

/** A short message shown at the bottom of the page. */
sealed interface Toast {
    data object Given : Toast
    data object WriteInSquare : Toast
    data object AllRight : Toast
    data class Wrong(val n: Int) : Toast
    data object PenHello : Toast
    data class Finger(val on: Boolean) : Toast
}

/** Everything the play screen shows. [puzzle] is null while the grid is being made. */
class PlayUi(
    val puzzle: Puzzle? = null,
    val entries: CharArray = CharArray(0),
    val cursor: Int = -1,
    val down: Boolean = false,
    val word: Word? = null,
    val wrong: Set<Int> = emptySet(),
    val solved: Boolean = false,
    val seconds: Int = 0,
    val chips: List<Char> = emptyList(),
    val toast: Toast? = null,
    val toastId: Int = 0,
    val ink: List<Stroke> = emptyList(),
    /** Bumps when the view should bring the current word on screen; zoom in too if [revealZoom]. */
    val revealId: Int = 0,
    val revealZoom: Boolean = false,
    val canReveal: Boolean = true,
) {
    fun copy(
        entries: CharArray = this.entries, cursor: Int = this.cursor, down: Boolean = this.down, word: Word? = this.word,
        wrong: Set<Int> = this.wrong, solved: Boolean = this.solved, seconds: Int = this.seconds,
        chips: List<Char> = this.chips, toast: Toast? = this.toast, toastId: Int = this.toastId,
        ink: List<Stroke> = this.ink, revealId: Int = this.revealId, revealZoom: Boolean = this.revealZoom,
    ) = PlayUi(puzzle, entries, cursor, down, word, wrong, solved, seconds, chips, toast, toastId, ink, revealId, revealZoom, canReveal)
}

/**
 * Runs one puzzle: wraps [Game], reads handwriting, keeps time and saves progress (300 ms
 * after the last change, and straight away in [onPause]).
 */
class PlayViewModel(
    val spec: PuzzleSpec,
    private val load: suspend (PuzzleSpec) -> Puzzle,
    private val store: ProgressStore,
    private val recent: RecentStore,
    private val recogniser: Recogniser,
    scope: CoroutineScope? = null,
    private val background: CoroutineDispatcher = Dispatchers.Default,
) : ViewModel() {
    private val scope = scope ?: viewModelScope
    private val _state = MutableStateFlow(PlayUi())
    val state: StateFlow<PlayUi> = _state

    private var game: Game? = null
    private var seconds = 0
    private var saveJob: Job? = null
    private var inkJob: Job? = null
    private var chipJob: Job? = null
    private var chipCell = -1

    init {
        this.scope.launch {
            val (p, saved) = withContext(background) {
                if (!spec.isDaily) recent.push(spec.key)
                load(spec) to store.load(spec.key)
            }
            val g = Game(p, spec.difficulty, saved?.entries)
            seconds = saved?.seconds ?: 0
            game = g
            _state.value = PlayUi(puzzle = p, canReveal = spec.difficulty.canReveal)
            publish(reveal = true)
        }
    }

    // Keyboard

    fun onType(c: Char) = act(changed = true) { hideChips(); it.type(c) }
    fun onBackspace() = act(changed = true) { hideChips(); it.backspace() }
    fun onMove(dRow: Int, dCol: Int) = act { it.move(dRow, dCol) }
    fun onToggleDirection() = act(reveal = false) { it.toggleDirection() }
    fun onNextWord(step: Int) = act { it.nextWord(step) }

    // Touch

    fun onTap(cell: Int) = act(zoom = true) { it.tap(cell) }
    fun onTapClue(cell: Int, lower: Boolean) = act(zoom = true) { it.tapClue(cell, lower) }
    fun onSelect(word: Word) = act(zoom = true) { it.select(word) }

    /** A tap at page point (x, y): a letter square, or (style A) a clue square. */
    fun onTapAt(x: Float, y: Float) {
        val p = game?.puzzle ?: return
        val cell = Page.cellAt(p, x, y)
        if (cell < 0) return
        when {
            p.isLetter(cell) -> onTap(cell)
            p.style == Style.ARROW && p.type[cell] == CellType.CLUE -> onTapClue(cell, y - Page.cellTop(p, cell) >= Page.S / 2)
        }
    }

    // Handwriting: strokes collect until the pen rests, then become one letter.

    fun onInkStart(x: Float, y: Float, t: Long) {
        val p = game?.puzzle ?: return
        inkJob?.cancel()
        var ink = _state.value.ink
        if (ink.isNotEmpty() && outside(ink, x, y)) { finishInk(); ink = emptyList() }
        if (ink.isEmpty()) {
            val cell = Page.cellAt(p, x, y)
            if (cell >= 0 && p.isLetter(cell) && cell != _state.value.cursor) { game?.tap(cell); publish() }
        }
        _state.value = _state.value.copy(ink = _state.value.ink + listOf(listOf(Pt(x, y, t))))
    }

    fun onInkMove(x: Float, y: Float, t: Long) {
        val ink = _state.value.ink
        if (ink.isEmpty()) return
        _state.value = _state.value.copy(ink = ink.dropLast(1) + listOf(ink.last() + Pt(x, y, t)))
    }

    fun onInkEnd(x: Float, y: Float, t: Long) {
        onInkMove(x, y, t)
        val ink = _state.value.ink
        if (ink.isEmpty()) return
        if (isTap(ink)) {
            _state.value = _state.value.copy(ink = emptyList())
            val p0 = ink[0][0]
            onTapAt(p0.x, p0.y)
            return
        }
        inkJob = scope.launch { delay(INK_REST_MS); finishInk() }
    }

    fun onInkCancel() {
        val ink = _state.value.ink
        if (ink.isNotEmpty()) _state.value = _state.value.copy(ink = ink.dropLast(1))
    }

    /** Reads [strokes] as one letter and writes it in the square under their centre. */
    fun onInk(strokes: List<Stroke>) {
        val g = game ?: return
        val p = g.puzzle
        val cell = inkTarget(strokes, p)
        when {
            cell < 0 || !p.isLetter(cell) -> showToast(Toast.WriteInSquare)
            p.given[cell] -> showToast(Toast.Given)
            else -> scope.launch {
                val res = recogniser.recognise(strokes)
                if (res.isEmpty() || !g.write(cell, res[0])) return@launch
                showChips(cell, res.drop(1).take(5))
                changed()
                publish()
            }
        }
    }

    fun onChip(c: Char) {
        val g = game ?: return
        val cell = chipCell
        hideChips()
        if (cell >= 0 && g.write(cell, c)) changed()
        publish()
    }

    // Menu

    fun onCheck() {
        val g = game ?: return
        val n = g.check()
        showToast(if (n == 0) Toast.AllRight else Toast.Wrong(n))
        publish()
    }

    fun onRevealLetter() = act(changed = true, reveal = false) { it.revealLetter() }
    fun onRevealWord() = act(changed = true, reveal = false) { it.revealWord() }
    fun onClear() = act(changed = true, reveal = false) { it.clearAll(); seconds = 0 }

    fun onPenFound() = showToast(Toast.PenHello)
    fun onFingerToggled(on: Boolean) = showToast(Toast.Finger(on))

    /** One second of play; the screen calls this while it is showing. */
    fun tick() {
        val g = game ?: return
        if (g.solved) return
        seconds++
        _state.value = _state.value.copy(seconds = seconds)
        if (seconds % 10 == 0) scheduleSave(0)
    }

    /** The app is going to the background: save now. */
    fun onPause() {
        saveJob?.cancel()
        saveNow()
    }

    override fun onCleared() {
        onPause()
    }

    // Internals

    private fun act(changed: Boolean = false, reveal: Boolean = true, zoom: Boolean = false, f: (Game) -> Unit) {
        val g = game ?: return
        val wasSolved = g.solved
        f(g)
        if (changed) changed(wasSolved)
        publish(reveal = reveal, zoom = zoom)
    }

    private fun changed(wasSolved: Boolean = false) {
        val g = game ?: return
        if (g.solved && !wasSolved) { saveJob?.cancel(); saveNow() } else scheduleSave(SAVE_DEBOUNCE_MS)
    }

    private fun scheduleSave(delayMs: Long) {
        saveJob?.cancel()
        saveJob = scope.launch {
            delay(delayMs)
            val p = snapshot() ?: return@launch
            withContext(background) { store.save(spec.key, p) }
        }
    }

    private fun snapshot(): Progress? = game?.let {
        val done = it.progress()
        val percent = if (done > 0f) (done * 100).roundToInt().coerceAtLeast(1) else 0
        Progress(it.entriesString(), seconds, it.solved, percent)
    }

    private fun saveNow() {
        val p = snapshot() ?: return
        try { store.save(spec.key, p) } catch (_: Exception) { }
    }

    private fun publish(reveal: Boolean = false, zoom: Boolean = false) {
        val g = game ?: return
        val s = _state.value
        _state.value = s.copy(
            entries = g.entries.copyOf(), cursor = g.cursor, down = g.down, word = g.currentWord(),
            wrong = g.wrong, solved = g.solved, seconds = seconds,
            revealId = if (reveal) s.revealId + 1 else s.revealId, revealZoom = if (reveal) zoom else s.revealZoom,
        )
    }

    private fun showToast(t: Toast) {
        _state.value = _state.value.copy(toast = t, toastId = _state.value.toastId + 1)
    }

    private fun showChips(cell: Int, alts: List<Char>) {
        chipCell = cell
        _state.value = _state.value.copy(chips = alts)
        chipJob?.cancel()
        chipJob = scope.launch { delay(CHIPS_MS); hideChips() }
    }

    private fun hideChips() {
        chipJob?.cancel()
        chipCell = -1
        if (_state.value.chips.isNotEmpty()) _state.value = _state.value.copy(chips = emptyList())
    }

    private fun finishInk() {
        inkJob?.cancel()
        val strokes = _state.value.ink
        if (strokes.isEmpty()) return
        _state.value = _state.value.copy(ink = emptyList())
        onInk(strokes)
    }

    /** True when (x, y) is well away from the letter being written, so a new letter starts. */
    private fun outside(ink: List<Stroke>, x: Float, y: Float): Boolean {
        val pts = ink.flatten()
        val m = Page.S * 0.45f
        return x < pts.minOf { it.x } - m || x > pts.maxOf { it.x } + m || y < pts.minOf { it.y } - m || y > pts.maxOf { it.y } + m
    }

    private companion object {
        const val SAVE_DEBOUNCE_MS = 300L
        const val INK_REST_MS = 650L
        const val CHIPS_MS = 6000L
    }
}
