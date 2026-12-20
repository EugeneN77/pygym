package com.hivesiege.game.engine

import kotlin.math.max
import kotlin.math.min

/** Top-row y for a wave: each wave starts one drop lower, capped. */
fun waveStartY(wave: Int): Float =
    min(Config.WAVE_START_MAX, Config.WAVE1_START_Y + Config.WAVE_START_STEP * (wave - 1))

/** The marching drone grid. Row 0 is the top row. */
class Formation(startY: Float) {
    val alive = Array(Config.ROWS) { BooleanArray(Config.COLS) { true } }
    var originX = (Config.W - (Config.COLS - 1) * Config.CELL_W) / 2f
    var originY = startY
    var dir = 1
    var frame = 0
    private var stepTimer = 0f

    var aliveCount = Config.ROWS * Config.COLS
        private set

    fun x(col: Int) = originX + col * Config.CELL_W
    fun y(row: Int) = originY + row * Config.CELL_H

    fun isAlive(row: Int, col: Int) = alive[row][col]

    fun kill(row: Int, col: Int) {
        if (alive[row][col]) {
            alive[row][col] = false
            aliveCount--
        }
    }

    fun stepInterval(): Float = max(Config.MIN_STEP_TIME, aliveCount * Config.STEP_TIME_PER_ENEMY)

    /** Advances the march timer; returns true if the formation stepped this call. */
    fun update(dt: Float): Boolean {
        if (aliveCount == 0) return false
        stepTimer += dt
        if (stepTimer < stepInterval()) return false
        stepTimer = 0f
        step()
        return true
    }

    fun step() {
        var minCol = Config.COLS
        var maxCol = -1
        for (r in 0 until Config.ROWS) for (c in 0 until Config.COLS) {
            if (alive[r][c]) {
                minCol = min(minCol, c)
                maxCol = max(maxCol, c)
            }
        }
        if (maxCol < 0) return
        val dx = dir * Config.STEP_X
        val left = x(minCol) - Config.ENEMY_W / 2 + dx
        val right = x(maxCol) + Config.ENEMY_W / 2 + dx
        if (left < Config.EDGE_MARGIN || right > Config.W - Config.EDGE_MARGIN) {
            originY += Config.DROP_Y
            dir = -dir
        } else {
            originX += dx
        }
        frame = frame xor 1
    }

    /** Bottom edge of the lowest living drone, or -1 if none. */
    fun lowestBottom(): Float {
        for (r in Config.ROWS - 1 downTo 0) {
            if (alive[r].any { it }) return y(r) + Config.ENEMY_H / 2
        }
        return -1f
    }

    /** Finds a living drone whose box overlaps the vertical segment x, [yTop, yBottom]. Prefers the lowest. */
    fun hit(x: Float, yTop: Float, yBottom: Float): Pair<Int, Int>? {
        val col = Math.round((x - originX) / Config.CELL_W)
        if (col !in 0 until Config.COLS) return null
        if (x < x(col) - Config.ENEMY_W / 2 || x > x(col) + Config.ENEMY_W / 2) return null
        for (r in Config.ROWS - 1 downTo 0) {
            if (!alive[r][col]) continue
            val top = y(r) - Config.ENEMY_H / 2
            val bottom = y(r) + Config.ENEMY_H / 2
            if (yBottom >= top && yTop <= bottom) return r to col
        }
        return null
    }

    /** Lowest living row in a column, or -1. */
    fun lowestInColumn(col: Int): Int {
        for (r in Config.ROWS - 1 downTo 0) if (alive[r][col]) return r
        return -1
    }
}
