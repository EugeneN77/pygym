package com.hivesiege.game.engine

import kotlin.random.Random

/** A destructible barrier made of small cells (drawn as hexagons). */
class Barrier(val left: Float, val top: Float) {
    val cells = Array(Config.BARRIER_ROWS) { r -> BooleanArray(Config.BARRIER_COLS) { c -> inShape(r, c) } }

    val solidCount: Int get() = cells.sumOf { row -> row.count { it } }

    fun repair() {
        for (r in 0 until Config.BARRIER_ROWS) for (c in 0 until Config.BARRIER_COLS) cells[r][c] = inShape(r, c)
    }

    fun isSolid(x: Float, y: Float): Boolean {
        val c = ((x - left) / Config.BARRIER_CELL).toInt()
        val r = ((y - top) / Config.BARRIER_CELL).toInt()
        if (x < left || y < top || c >= Config.BARRIER_COLS || r >= Config.BARRIER_ROWS) return false
        return cells[r][c]
    }

    /** First solid point met when travelling from yFrom to yTo along x, or null. */
    fun firstHit(x: Float, yFrom: Float, yTo: Float): Float? {
        if (x < left || x >= left + Config.BARRIER_W) return null
        val stepSign = if (yTo >= yFrom) 1f else -1f
        var y = yFrom
        while ((yTo - y) * stepSign >= 0f) {
            if (isSolid(x, y)) return y
            y += stepSign * 0.5f
        }
        return null
    }

    /** Blasts a small crater around (x, y): every cell within radius 1, some ragged chips beyond. */
    fun damage(x: Float, y: Float, rng: Random) {
        val cc = ((x - left) / Config.BARRIER_CELL).toInt()
        val cr = ((y - top) / Config.BARRIER_CELL).toInt()
        for (dr in -2..2) for (dc in -2..2) {
            val r = cr + dr
            val c = cc + dc
            if (r !in 0 until Config.BARRIER_ROWS || c !in 0 until Config.BARRIER_COLS) continue
            val d = maxOf(kotlin.math.abs(dr), kotlin.math.abs(dc))
            if (d <= 1 || rng.nextFloat() < 0.35f) cells[r][c] = false
        }
    }

    /** Erases cells overlapping a rectangle (a drone pushing through). Returns true if anything changed. */
    fun erase(l: Float, t: Float, r: Float, b: Float): Boolean {
        var changed = false
        for (row in 0 until Config.BARRIER_ROWS) for (col in 0 until Config.BARRIER_COLS) {
            if (!cells[row][col]) continue
            val cl = left + col * Config.BARRIER_CELL
            val ct = top + row * Config.BARRIER_CELL
            if (cl + Config.BARRIER_CELL > l && cl < r && ct + Config.BARRIER_CELL > t && ct < b) {
                cells[row][col] = false
                changed = true
            }
        }
        return changed
    }

    companion object {
        /** Arch shape: clipped top corners and a notch in the bottom middle. */
        fun inShape(r: Int, c: Int): Boolean {
            val last = Config.BARRIER_COLS - 1
            if (r == 0 && (c < 2 || c > last - 2)) return false
            if (r == 1 && (c == 0 || c == last)) return false
            if (r >= Config.BARRIER_ROWS - 2 && c in 3..last - 3) return false
            return true
        }
    }
}
