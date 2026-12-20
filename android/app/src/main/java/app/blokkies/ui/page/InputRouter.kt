package app.blokkies.ui.page

import kotlin.math.hypot

enum class PKind { PEN, TOUCH, MOUSE }
enum class Phase { DOWN, MOVE, UP, CANCEL, HOVER }

data class PointerEv(val id: Long, val kind: PKind, val phase: Phase, val x: Float, val y: Float, val t: Long)

sealed interface Action {
    data class InkStart(val x: Float, val y: Float, val t: Long) : Action
    data class InkMove(val x: Float, val y: Float, val t: Long) : Action
    data class InkEnd(val x: Float, val y: Float, val t: Long) : Action
    data object InkCancel : Action
    data class Tap(val x: Float, val y: Float) : Action
    data class Pan(val dx: Float, val dy: Float) : Action
    data class Pinch(val factor: Float, val cx: Float, val cy: Float) : Action
}

/**
 * Decides what each pointer event means, in screen pixels. The pen always writes; one finger
 * taps or moves the page (or writes, with [fingerWrites]); two fingers zoom. Finger touches are
 * ignored while the pen is down or has just hovered, so a resting palm does nothing.
 */
class InputRouter(var fingerWrites: Boolean = false) {
    private enum class Mode { NONE, TAP, PAN, PINCH, INK }

    private var mode = Mode.NONE
    private val touches = LinkedHashMap<Long, Pair<Float, Float>>()
    private val ignored = HashSet<Long>()
    private var inkId = -1L
    private var penDown = false
    private var lastPen = Long.MIN_VALUE / 2
    private var start = Pair(0f, 0f)
    private var last = Pair(0f, 0f)
    private var pinchDist = 1f
    private var pinchMid = Pair(0f, 0f)

    fun onEvent(e: PointerEv): List<Action> = if (e.kind == PKind.PEN) pen(e) else finger(e)

    private fun pen(e: PointerEv): List<Action> {
        lastPen = e.t
        return when (e.phase) {
            Phase.HOVER -> emptyList()
            Phase.DOWN -> {
                val out = ArrayList<Action>()
                if (mode == Mode.INK && inkId != e.id) out += Action.InkCancel
                touches.keys.forEach { ignored += it }
                touches.clear()
                penDown = true; mode = Mode.INK; inkId = e.id
                out += Action.InkStart(e.x, e.y, e.t)
                out
            }
            Phase.MOVE -> if (mode == Mode.INK && inkId == e.id) listOf(Action.InkMove(e.x, e.y, e.t)) else emptyList()
            Phase.UP -> {
                penDown = false
                if (mode == Mode.INK && inkId == e.id) { mode = Mode.NONE; inkId = -1; listOf(Action.InkEnd(e.x, e.y, e.t)) } else emptyList()
            }
            Phase.CANCEL -> {
                penDown = false
                if (mode == Mode.INK && inkId == e.id) { mode = Mode.NONE; inkId = -1; listOf(Action.InkCancel) } else emptyList()
            }
        }
    }

    private fun finger(e: PointerEv): List<Action> {
        if (e.phase == Phase.HOVER) return emptyList()
        if (e.phase == Phase.DOWN && (penDown || e.t - lastPen < PALM_MS)) { ignored += e.id; return emptyList() }
        if (e.id in ignored) {
            if (e.phase == Phase.UP || e.phase == Phase.CANCEL) ignored -= e.id
            return emptyList()
        }
        val p = Pair(e.x, e.y)
        return when (e.phase) {
            Phase.DOWN -> {
                touches[e.id] = p
                when (touches.size) {
                    1 -> {
                        start = p; last = p
                        if (fingerWrites) { mode = Mode.INK; inkId = e.id; listOf(Action.InkStart(e.x, e.y, e.t)) }
                        else { mode = Mode.TAP; emptyList() }
                    }
                    2 -> {
                        val wasInk = mode == Mode.INK
                        mode = Mode.PINCH; inkId = -1
                        val (a, b) = touches.values.toList()
                        pinchDist = hypot(a.first - b.first, a.second - b.second).coerceAtLeast(1f)
                        pinchMid = mid(a, b)
                        if (wasInk) listOf(Action.InkCancel) else emptyList()
                    }
                    else -> emptyList()
                }
            }
            Phase.MOVE -> {
                if (e.id !in touches) return emptyList()
                touches[e.id] = p
                when (mode) {
                    Mode.INK -> if (inkId == e.id) listOf(Action.InkMove(e.x, e.y, e.t)) else emptyList()
                    Mode.TAP -> if (hypot(e.x - start.first, e.y - start.second) > SLOP) {
                        mode = Mode.PAN
                        val pan = Action.Pan(e.x - start.first, e.y - start.second)
                        last = p
                        listOf(pan)
                    } else emptyList()
                    Mode.PAN -> {
                        val pan = Action.Pan(e.x - last.first, e.y - last.second)
                        last = p
                        listOf(pan)
                    }
                    Mode.PINCH -> {
                        val (a, b) = touches.values.take(2)
                        val d = hypot(a.first - b.first, a.second - b.second).coerceAtLeast(1f)
                        val m = mid(a, b)
                        val out = listOf(
                            Action.Pinch(d / pinchDist, m.first, m.second),
                            Action.Pan(m.first - pinchMid.first, m.second - pinchMid.second),
                        )
                        pinchDist = d; pinchMid = m
                        out
                    }
                    Mode.NONE -> emptyList()
                }
            }
            Phase.UP, Phase.CANCEL -> {
                if (touches.remove(e.id) == null) return emptyList()
                val out = when (mode) {
                    Mode.TAP -> if (e.phase == Phase.UP) listOf(Action.Tap(start.first, start.second)) else emptyList()
                    Mode.INK -> if (inkId == e.id) listOf(if (e.phase == Phase.UP) Action.InkEnd(e.x, e.y, e.t) else Action.InkCancel) else emptyList()
                    else -> emptyList()
                }
                if (mode == Mode.PINCH && touches.size == 1) { mode = Mode.PAN; last = touches.values.first() }
                else if (touches.isEmpty()) { mode = Mode.NONE; inkId = -1 }
                else if (mode != Mode.PINCH && mode != Mode.PAN) mode = Mode.NONE
                out
            }
            Phase.HOVER -> emptyList()
        }
    }

    private fun mid(a: Pair<Float, Float>, b: Pair<Float, Float>) = Pair((a.first + b.first) / 2, (a.second + b.second) / 2)

    private companion object {
        const val SLOP = 8f
        const val PALM_MS = 300L
    }
}
