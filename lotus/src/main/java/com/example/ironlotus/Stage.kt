package com.example.ironlotus

import kotlin.math.sin

const val SCREEN_W = 240
const val SCREEN_H = 160

/** Screen row of the floor (world y = 0). */
const val FLOOR_Y = 146
const val WALL_TOP = 102
const val WALL_BOTTOM = 122

/** The mountain courtyard at dusk. */
object Stage {
    private fun c(v: Long) = v.toInt()

    private val SKY = intArrayOf(
        c(0xFF22163E), c(0xFF34205A), c(0xFF53286A), c(0xFF7A2E6E), c(0xFFA83A6C), c(0xFFD45A62), c(0xFFEE8A5C), c(0xFFF6B466),
    )
    private val SUN = c(0xFFFFD98A)
    private val SUN_CORE = c(0xFFFFF0B8)
    private val FAR = c(0xFF7A4482)
    private val FAR_RIM = c(0xFF9A5C96)
    private val NEAR = c(0xFF3E2452)
    private val NEAR_RIM = c(0xFF55316A)
    private val WALL = c(0xFF8C8076)
    private val WALL_DARK = c(0xFF6E6258)
    private val MORTAR = c(0xFF574C45)
    private val CAP = c(0xFFB2A698)
    private val TILE_A = c(0xFFB49E84)
    private val TILE_B = c(0xFFA48E74)
    private val JOINT = c(0xFF76665A)
    private val TRUNK = c(0xFF4A2A22)
    private val TRUNK_LIT = c(0xFF6A3E30)
    private val BLOSSOM = intArrayOf(c(0xFFE07AA6), c(0xFFF4A6C4), c(0xFFFFD0E0))
    val PETAL = c(0xFFFFC4DA)

    private val BAYER = intArrayOf(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5)

    /** Small deterministic hash for scattering details. */
    private fun hash(x: Int, y: Int): Int {
        var h = x * 374761393 + y * 668265263
        h = (h xor (h ushr 13)) * 1274126177
        return (h xor (h ushr 16)) and 0x7FFFFFFF
    }

    fun paint(pix: Pix) {
        sky(pix)
        mountains(pix)
        wall(pix)
        floor(pix)
        tree(pix, 24, false)
        tree(pix, 216, true)
    }

    private fun sky(pix: Pix) {
        val bandH = WALL_TOP / (SKY.size - 1).toFloat()
        for (y in 0 until WALL_TOP) {
            val f = y / bandH
            val i = f.toInt().coerceAtMost(SKY.size - 2)
            val t = f - i
            for (x in 0 until SCREEN_W) {
                val threshold = (BAYER[(y and 3) * 4 + (x and 3)] + 0.5f) / 16f
                pix[x, y] = if (t > threshold) SKY[i + 1] else SKY[i]
            }
        }
        // Low sun sitting on the far ridge.
        for (y in 52..96) for (x in 132..176) {
            val dx = x - 154
            val dy = y - 76
            val d = dx * dx + dy * dy
            if (d <= 18 * 18) pix[x, y] = if (d <= 11 * 11) SUN_CORE else SUN
        }
        // Thin cloud streaks.
        for ((cx, cy, len) in listOf(Triple(40, 30, 46), Triple(150, 42, 38), Triple(190, 22, 30), Triple(86, 52, 30))) {
            for (x in cx until cx + len) {
                pix[x, cy] = c(0xFFE58A86)
                if (x in cx + 4 until cx + len - 6) pix[x, cy + 1] = c(0xFFB85672)
            }
        }
    }

    private fun ridge(x: Int, base: Float, a: Float, b: Float, phase: Float) =
        (base - a * sin(x * 0.031f + phase) - b * sin(x * 0.083f + phase * 2.1f) - 3f * sin(x * 0.21f + phase)).toInt()

    private fun mountains(pix: Pix) {
        for (x in 0 until SCREEN_W) {
            val top = ridge(x, 74f, 12f, 6f, 0.6f)
            for (y in top until WALL_TOP) pix[x, y] = if (y == top) FAR_RIM else FAR
            // Snow-lit flecks on the high peaks.
            if (top < 66) pix[x, top + 1] = FAR_RIM
        }
        for (x in 0 until SCREEN_W) {
            val top = ridge(x, 92f, 7f, 5f, 2.4f)
            for (y in top until WALL_TOP) pix[x, y] = if (y <= top + 1) NEAR_RIM else NEAR
        }
    }

    private fun wall(pix: Pix) {
        pix.fill(0, WALL_TOP, SCREEN_W, WALL_BOTTOM - WALL_TOP, WALL)
        pix.fill(0, WALL_TOP, SCREEN_W, 3, CAP)
        pix.fill(0, WALL_TOP + 3, SCREEN_W, 1, WALL_DARK)
        var row = 0
        var y = WALL_TOP + 4
        while (y < WALL_BOTTOM) {
            pix.fill(0, y, SCREEN_W, 1, MORTAR)
            val off = if (row % 2 == 0) 0 else 9
            var x = off
            while (x < SCREEN_W) {
                pix.fill(x, y, 1, 6, MORTAR)
                if (hash(x, y) % 3 == 0) pix.fill(x + 2, y + 2, 3, 1, WALL_DARK)
                x += 18
            }
            y += 6
            row++
        }
        pix.fill(0, WALL_BOTTOM - 1, SCREEN_W, 1, MORTAR)
    }

    private fun floor(pix: Pix) {
        val rows = intArrayOf(WALL_BOTTOM, 126, 131, 137, 144, 152, SCREEN_H)
        for (r in 0 until rows.size - 1) {
            val y0 = rows[r]
            val y1 = rows[r + 1]
            val w = 18 + r * 7
            val off = if (r % 2 == 0) 0 else w / 2
            for (y in y0 until y1) for (x in 0 until SCREEN_W) {
                val tile = Math.floorMod(x - off + (y - y0) * (x - 120) / 160, w)
                val idx = (x - off + 1000 * w) / w
                pix[x, y] = when {
                    y == y0 -> JOINT
                    tile == 0 -> JOINT
                    else -> if (idx % 2 == 0) TILE_A else TILE_B
                }
            }
        }
        // Shadow line where the wall meets the floor.
        pix.fill(0, WALL_BOTTOM, SCREEN_W, 2, MORTAR)
    }

    private fun tree(pix: Pix, x: Int, flip: Boolean) {
        val d = if (flip) -1 else 1
        pix.line(x, WALL_BOTTOM + 4, x + d * 3, 88, 5, TRUNK)
        pix.line(x - d, WALL_BOTTOM + 4, x + d * 2, 92, 1, TRUNK_LIT)
        pix.line(x + d * 3, 92, x + d * 16, 74, 3, TRUNK)
        pix.line(x + d * 2, 96, x - d * 10, 80, 3, TRUNK)
        pix.line(x + d * 3, 88, x + d * 4, 66, 2, TRUNK)
        val blobs = listOf(
            Triple(x + d * 16, 70, 11f), Triple(x - d * 10, 76, 10f), Triple(x + d * 4, 60, 12f),
            Triple(x + d * 24, 80, 8f), Triple(x - d * 18, 86, 7f), Triple(x + d * 10, 84, 8f),
        )
        for ((bx, by, r) in blobs) pix.disc(bx, by, r, BLOSSOM[0])
        for ((bx, by, r) in blobs) {
            val ri = r.toInt()
            for (yy in by - ri..by + ri) for (xx in bx - ri..bx + ri) {
                val dx = xx - bx
                val dy = yy - by
                if (dx * dx + dy * dy > ri * ri) continue
                val h = hash(xx, yy) % 9
                if (dy < 0 && h < 4) pix[xx, yy] = BLOSSOM[1]
                if (dy < -ri / 2 && h == 0) pix[xx, yy] = BLOSSOM[2]
            }
        }
        // Fallen petals around the roots.
        for (i in 0 until 14) {
            val px = x + (hash(i, x) % 40) - 20
            val py = WALL_BOTTOM + 2 + hash(x, i) % 8
            pix[px, py] = BLOSSOM[1]
        }
    }

    /** Petals drifting across the courtyard. */
    fun petals(pix: Pix, frame: Int) {
        for (i in 0 until 18) {
            val speed = 0.25f + (i % 4) * 0.1f
            val x = Math.floorMod((i * 53 + (frame * speed).toInt()), SCREEN_W + 20) - 10
            val baseY = (i * 37) % 120 + 20
            val y = baseY + ((frame * 0.2f + i * 11) % 60).toInt() + (3 * sin((frame + i * 20) * 0.05f)).toInt()
            if (y in 26 until SCREEN_H) {
                pix[x, y] = PETAL
                if ((frame / 8 + i) % 2 == 0) pix[x + 1, y] = PETAL else pix[x, y + 1] = PETAL
            }
        }
    }
}
