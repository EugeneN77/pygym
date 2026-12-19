package com.example.snake

import kotlin.math.max

enum class Dir(val dx: Int, val dy: Int) {
    UP(0, -1), DOWN(0, 1), LEFT(-1, 0), RIGHT(1, 0);

    fun isOpposite(other: Dir) = dx == -other.dx && dy == -other.dy
}

enum class State { READY, RUNNING, PAUSED, OVER }

data class Cell(val x: Int, val y: Int)

/** All game rules. No Android dependencies, so it is unit-tested on the JVM. */
class SnakeGame(
    val cols: Int = 20,
    val rows: Int = 24,
    private val pickFood: (free: List<Cell>) -> Cell = { it.random() },
) {
    private val body = ArrayDeque<Cell>()
    private val turns = ArrayDeque<Dir>()
    private var dir = Dir.RIGHT

    val snake: List<Cell> get() = body
    var food: Cell? = null
        private set
    var score = 0
        private set
    var state = State.READY
        private set

    /** Speed level 1 (slow) to 5 (fast); out-of-range values are clamped. */
    var speed = 3
        set(value) {
            field = value.coerceIn(1, SPEEDS.size)
        }

    /** When true, leaving one edge re-enters from the opposite edge instead of dying. */
    var wrap = false

    init {
        placeSnake()
    }

    fun start() {
        placeSnake()
        score = 0
        state = State.RUNNING
        spawnFood()
    }

    fun turn(newDir: Dir) {
        if (state != State.RUNNING || turns.size >= 2) return
        val last = turns.lastOrNull() ?: dir
        if (newDir == last || newDir.isOpposite(last)) return
        turns.addLast(newDir)
    }

    /** Advances one step. Returns true if food was eaten. */
    fun tick(): Boolean {
        if (state != State.RUNNING) return false
        turns.removeFirstOrNull()?.let { dir = it }

        val head = body.first()
        var next = Cell(head.x + dir.dx, head.y + dir.dy)
        if (wrap) next = Cell(Math.floorMod(next.x, cols), Math.floorMod(next.y, rows))
        val eats = next == food
        // The tail moves away this step unless we grow, so it is not an obstacle.
        val obstacles = if (eats) body else body.subList(0, body.size - 1)
        if (next.x !in 0 until cols || next.y !in 0 until rows || next in obstacles) {
            state = State.OVER
            return false
        }

        body.addFirst(next)
        if (eats) {
            score++
            spawnFood()
        } else {
            body.removeLast()
        }
        return eats
    }

    fun togglePause() {
        state = when (state) {
            State.RUNNING -> State.PAUSED
            State.PAUSED -> State.RUNNING
            else -> state
        }
    }

    fun pause() {
        if (state == State.RUNNING) state = State.PAUSED
    }

    fun tickMillis(): Long {
        val (base, step, floor) = SPEEDS[speed - 1]
        return max(floor, base - step * score).toLong()
    }

    private fun placeSnake() {
        body.clear()
        turns.clear()
        dir = Dir.RIGHT
        food = null
        val cx = cols / 2
        val cy = rows / 2
        for (i in 0 until 3) body.addLast(Cell(cx - i, cy))
    }

    private fun spawnFood() {
        val occupied = body.toHashSet()
        val free = ArrayList<Cell>(cols * rows - occupied.size)
        for (y in 0 until rows) for (x in 0 until cols) {
            val c = Cell(x, y)
            if (c !in occupied) free.add(c)
        }
        if (free.isEmpty()) {
            food = null
            state = State.OVER
        } else {
            food = pickFood(free)
        }
    }

    private companion object {
        /** Per speed level: base interval, ms faster per point, fastest interval. */
        val SPEEDS = listOf(
            Triple(260, 10, 110),
            Triple(220, 9, 90),
            Triple(180, 8, 70),
            Triple(140, 6, 55),
            Triple(110, 5, 45),
        )
    }
}
