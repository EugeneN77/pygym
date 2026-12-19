package com.example.ironlotus

import kotlin.math.abs

/** A tiny ARGB raster with the few drawing operations the game needs. Out-of-range writes are ignored. */
class Pix(val w: Int, val h: Int) {
    val px = IntArray(w * h)

    operator fun get(x: Int, y: Int): Int = px[y * w + x]

    operator fun set(x: Int, y: Int, c: Int) {
        if (x in 0 until w && y in 0 until h) px[y * w + x] = c
    }

    fun copyFrom(o: Pix) = System.arraycopy(o.px, 0, px, 0, px.size)

    fun fill(x: Int, y: Int, fw: Int, fh: Int, c: Int) {
        val x0 = x.coerceAtLeast(0)
        val y0 = y.coerceAtLeast(0)
        val x1 = (x + fw).coerceAtMost(w)
        val y1 = (y + fh).coerceAtMost(h)
        for (yy in y0 until y1) {
            val row = yy * w
            for (xx in x0 until x1) px[row + xx] = c
        }
    }

    /** A square brush [t] pixels wide dragged from (x0, y0) to (x1, y1). */
    fun line(x0: Int, y0: Int, x1: Int, y1: Int, t: Int, c: Int) {
        val dx = abs(x1 - x0)
        val dy = -abs(y1 - y0)
        val sx = if (x0 < x1) 1 else -1
        val sy = if (y0 < y1) 1 else -1
        var err = dx + dy
        var x = x0
        var y = y0
        val o = t / 2
        while (true) {
            if (t <= 1) set(x, y, c) else fill(x - o, y - o, t, t, c)
            if (x == x1 && y == y1) break
            val e2 = 2 * err
            if (e2 >= dy) {
                err += dy
                x += sx
            }
            if (e2 <= dx) {
                err += dx
                y += sy
            }
        }
    }

    fun disc(cx: Int, cy: Int, r: Float, c: Int) {
        val ri = r.toInt() + 1
        val rr = r * r + r * 0.6f
        for (dy in -ri..ri) for (dx in -ri..ri) if (dx * dx + dy * dy <= rr) set(cx + dx, cy + dy, c)
    }

    fun ellipse(cx: Int, cy: Int, rx: Float, ry: Float, c: Int) {
        if (rx <= 0f || ry <= 0f) return
        val xi = rx.toInt() + 1
        val yi = ry.toInt() + 1
        for (dy in -yi..yi) for (dx in -xi..xi) {
            val v = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
            if (v <= 1.0f) set(cx + dx, cy + dy, c)
        }
    }

    /** Mixes [c] into the area by [a] (0..1). */
    fun tint(x: Int, y: Int, fw: Int, fh: Int, c: Int, a: Float) {
        val x0 = x.coerceAtLeast(0)
        val y0 = y.coerceAtLeast(0)
        val x1 = (x + fw).coerceAtMost(w)
        val y1 = (y + fh).coerceAtMost(h)
        for (yy in y0 until y1) for (xx in x0 until x1) px[yy * w + xx] = mix(px[yy * w + xx], c, a)
    }

    companion object {
        fun mix(a: Int, b: Int, t: Float): Int {
            fun ch(s: Int) = ((a shr s and 0xFF) + (((b shr s and 0xFF) - (a shr s and 0xFF)) * t)).toInt()
            return (0xFF shl 24) or (ch(16) shl 16) or (ch(8) shl 8) or ch(0)
        }
    }
}
