package com.pygym.spirewarden.core

import kotlin.math.abs
import kotlin.math.sin
import kotlin.random.Random

/** All sprites are drawn from shapes; there are no image assets. */
object Art {

    private class Palette(val body: Int, val belly: Int, val wing: Int, val horn: Int, val eye: Int)

    private val PALETTES = mapOf(
        EnemyKind.BAT to Palette(0xFF6E7FA6.toInt(), 0xFF8E9DC0.toInt(), 0xFF3C4768.toInt(), 0xFF6E7FA6.toInt(), 0xFFFF4A4A.toInt()),
        EnemyKind.IMP to Palette(0xFF4FAE6E.toInt(), 0xFF7CD394.toInt(), 0xFF2B6A44.toInt(), 0xFFEDE3C0.toInt(), 0xFFFFE14A.toInt()),
        EnemyKind.HORNED to Palette(0xFFB0577F.toInt(), 0xFFD07DA0.toInt(), 0xFF5E2747.toInt(), 0xFFEDE3C0.toInt(), 0xFFFFA03C.toInt()),
        EnemyKind.DREAD to Palette(0xFFD9B25B.toInt(), 0xFFF0D28A.toInt(), 0xFF7A561C.toInt(), 0xFFFFF0B8.toInt(), 0xFFFF4A1F.toInt()),
    )

    fun debrisColors(kind: EnemyKind): IntArray {
        val p = PALETTES.getValue(kind)
        return intArrayOf(p.body, p.wing, p.belly, 0xFFFFE9A8.toInt())
    }

    private fun mirror(p: FloatArray) = FloatArray(p.size) { i -> if (i % 2 == 0) -p[i] else p[i] }

    // Gargoyle parts, upright, centered on the torso.
    private val BAT_WING_L = floatArrayOf(-3f, -2f, -15f, -8f, -13f, -3f, -11.5f, 1f, -8.5f, -0.5f, -6.5f, 4f, -3f, 3f)
    private val BAT_WING_R = mirror(BAT_WING_L)
    private val IMP_WING_L = floatArrayOf(-3f, -2f, -11.5f, -7.5f, -10.5f, -2f, -8f, 0f, -6f, 3.5f, -3f, 3f)
    private val IMP_WING_R = mirror(IMP_WING_L)
    private val GARG_WING_L = floatArrayOf(-3f, -3f, -9f, -10f, -17f, -11f, -14.5f, -5f, -17f, 0f, -12f, -1f, -10f, 5f, -4f, 3f)
    private val GARG_WING_R = mirror(GARG_WING_L)
    private val EAR_L = floatArrayOf(-3.6f, -6f, -2.8f, -11f, -0.8f, -7f)
    private val EAR_R = mirror(EAR_L)
    private val HORN_S_L = floatArrayOf(-2.4f, -6.8f, -5.2f, -11f, -0.9f, -7.6f)
    private val HORN_S_R = mirror(HORN_S_L)
    private val HORN_B_L = floatArrayOf(-2.2f, -7f, -6f, -9.5f, -8.5f, -14.5f, -4.6f, -11.6f, -0.8f, -7.9f)
    private val HORN_B_R = mirror(HORN_B_L)
    private val CROWN = floatArrayOf(-4f, -6.5f, -6.5f, -13.5f, -2.6f, -9f, 0f, -15.5f, 2.6f, -9f, 6.5f, -13.5f, 4f, -6.5f)

    // Warden parts, centered on the body; feet at y = +12.
    private val ROBE = floatArrayOf(-9f, 12f, 9f, 12f, 5f, -1f, -5f, -1f)
    private val ROBE_TRIM = floatArrayOf(-9f, 12f, 9f, 12f, 8.2f, 9.4f, -8.2f, 9.4f)
    private val SLEEVE_L = floatArrayOf(-4.5f, -0.5f, -10f, -7f, -8f, -8.6f, -3f, -2.6f)
    private val SLEEVE_R = mirror(SLEEVE_L)
    private val BEARD = floatArrayOf(-3f, -3.5f, 3f, -3.5f, 0f, 3f)
    private val HAT = floatArrayOf(-7f, -7f, 7f, -7f, 2.5f, -17f, 4.5f, -20f, 0.5f, -18f)

    private val DIAMOND = floatArrayOf(0f, -8f, 6f, 0f, 0f, 8f, -6f, 0f)
    private val DIAMOND_IN = floatArrayOf(0f, -4.5f, 3.3f, 0f, 0f, 4.5f, -3.3f, 0f)
    private val HAT_ICON = floatArrayOf(-6f, 4f, 6f, 4f, 1f, -8f)

    private const val STAR_N = 80
    private val starX = FloatArray(STAR_N)
    private val starY = FloatArray(STAR_N)
    private val starR = FloatArray(STAR_N)
    private val starPhase = FloatArray(STAR_N)
    private val starSpeed = FloatArray(STAR_N)
    private val tmp = FloatArray(6)

    init {
        val r = Random(7)
        for (i in 0 until STAR_N) {
            starX[i] = r.nextFloat() * Game.W
            starY[i] = r.nextFloat() * 900f
            starR[i] = 0.5f + r.nextFloat() * 1.1f
            starPhase[i] = r.nextFloat() * 6.28f
            starSpeed[i] = 0.6f + r.nextFloat() * 2.2f
        }
    }

    // ---------------------------------------------------------------- scenery

    fun background(g: Gfx, w: Float, h: Float, t: Float, moon: Boolean = true) {
        g.fillGradientV(0f, 0f, w, h, 0xFF0A0A22.toInt(), 0xFF2B1742.toInt())
        val base = h - Game.RAMPART_H
        for (i in 0 until STAR_N) {
            if (starY[i] > base - 40f) continue
            val a = 0.3f + 0.7f * abs(sin(t * starSpeed[i] + starPhase[i]))
            g.fillCircle(starX[i], starY[i], starR[i], withAlpha(0xFFFFFFFF.toInt(), a))
        }
        if (moon) moon(g, w, h)

        // Distant towers of the keep
        towers(g, w, base, t)
    }

    private fun moon(g: Gfx, w: Float, h: Float) {
        val mx = w * 0.85f
        val my = h * 0.66f
        g.fillCircle(mx, my, 40f, 0x12FFF3D0)
        g.fillCircle(mx, my, 31f, 0x1CFFF3D0)
        g.fillCircle(mx, my, 23f, 0xFFE9E1C4.toInt())
        g.fillCircle(mx - 7f, my - 5f, 4.4f, 0xFFD3C9A6.toInt())
        g.fillCircle(mx + 6f, my + 5f, 3.5f, 0xFFD3C9A6.toInt())
        g.fillCircle(mx + 3f, my - 10f, 2.2f, 0xFFD3C9A6.toInt())
    }

    private fun towers(g: Gfx, w: Float, base: Float, t: Float) {
        val far = 0xFF1C1335.toInt()
        g.fillRect(0f, base - 30f, w, 30f, far)
        tower(g, 28f, base, 20f, 92f, 30f, far, t, 0.3f)
        tower(g, 78f, base, 14f, 58f, 20f, far, t, 1.7f)
        tower(g, 128f, base, 16f, 74f, 24f, far, t, 2.9f)
        tower(g, 236f, base, 14f, 64f, 22f, far, t, 4.1f)
        tower(g, 300f, base, 24f, 104f, 34f, far, t, 5.3f)
        tower(g, 346f, base, 14f, 60f, 20f, far, t, 0.9f)
        g.fillGradientV(0f, base - 50f, w, 50f, 0x00000000, 0x40301C55)
    }

    private fun tower(g: Gfx, cx: Float, base: Float, w: Float, hgt: Float, roof: Float, color: Int, t: Float, ph: Float) {
        g.fillRect(cx - w / 2, base - hgt, w, hgt, color)
        tmp[0] = cx - w / 2 - 2f; tmp[1] = base - hgt
        tmp[2] = cx + w / 2 + 2f; tmp[3] = base - hgt
        tmp[4] = cx; tmp[5] = base - hgt - roof
        g.fillPoly(tmp, color)
        val glow = 0.55f + 0.45f * sin(t * 1.3f + ph)
        g.fillRect(cx - 1.5f, base - hgt + 10f, 3f, 5f, withAlpha(0xFFFFC76A.toInt(), glow))
    }

    fun rampart(g: Gfx, w: Float, h: Float, top: Float) {
        val stone = 0xFF3B3252.toInt()
        val dark = 0xFF2A2340.toInt()
        val light = 0xFF554A74.toInt()
        var x = -6f
        while (x < w) {
            g.fillRect(x, top - 10f, 20f, 10f, stone)
            g.fillRect(x, top - 10f, 20f, 2f, light)
            x += 34f
        }
        g.fillRect(0f, top, w, h - top, stone)
        g.fillRect(0f, top, w, 2f, light)
        var row = 0
        var y = top + 13f
        while (y < h) {
            g.fillRect(0f, y, w, 1.2f, dark)
            var bx = if (row % 2 == 0) 10f else 27f
            while (bx < w) {
                g.fillRect(bx, y - 13f + 2f, 1.2f, 11f, dark)
                bx += 34f
            }
            row++
            y += 13f
        }
    }

    // ---------------------------------------------------------------- actors

    fun warden(g: Gfx, x: Float, y: Float, t: Float, orbReady: Boolean) {
        g.save()
        g.translate(x, y)
        g.scale(1.2f, 1.2f)
        g.fillPoly(SLEEVE_L, 0xFF4A3196.toInt())
        g.fillPoly(SLEEVE_R, 0xFF4A3196.toInt())
        g.fillCircle(-9.2f, -8.2f, 1.5f, 0xFFF1C9A5.toInt())
        g.fillCircle(9.2f, -8.2f, 1.5f, 0xFFF1C9A5.toInt())
        g.fillPoly(ROBE, 0xFF5B3FB0.toInt())
        g.fillPoly(ROBE_TRIM, 0xFF8E6BFF.toInt())
        g.fillRect(-5.6f, 3f, 11.2f, 1.6f, 0xFFFFD25A.toInt())
        g.fillCircle(0f, -4.5f, 3.6f, 0xFFF1C9A5.toInt())
        g.fillCircle(-1.2f, -5f, 0.55f, 0xFF2A1C48.toInt())
        g.fillCircle(1.2f, -5f, 0.55f, 0xFF2A1C48.toInt())
        g.fillPoly(BEARD, 0xFFE6E6EE.toInt())
        g.fillPoly(HAT, 0xFF3A2A85.toInt())
        g.fillRect(-8.5f, -8f, 17f, 2.4f, 0xFF2E2170.toInt())
        g.fillCircle(1f, -12f, 1.2f, 0xFFFFD25A.toInt())
        g.restore()

        // Spell orb hovering over the warden's hat: bolts are cast from here.
        val oy = y - 30f + sin(t * 4f) * 1.5f
        if (orbReady) {
            g.fillCircle(x, oy, 7.5f, 0x446FF3FF)
            g.fillCircle(x, oy, 3.6f, 0xFFBFFBFF.toInt())
            g.fillCircle(x, oy, 1.6f, 0xFFFFFFFF.toInt())
        } else {
            g.fillCircle(x, oy, 2.2f, 0x886FF3FF.toInt())
        }
    }

    fun shield(g: Gfx, x: Float, y: Float, t: Float) {
        val a = 0.55f + 0.3f * sin(t * 6f)
        g.fillCircle(x, y, 20f, withAlpha(0xFF5CFFB0.toInt(), 0.12f))
        g.strokeCircle(x, y, 20f, 1.6f, withAlpha(0xFF7CF5C4.toInt(), a))
    }

    fun gargoyle(g: Gfx, kind: EnemyKind, x: Float, y: Float, angle: Float, flap: Float, t: Float) {
        val p = PALETTES.getValue(kind)
        g.save()
        g.translate(x, y)
        if (angle != 0f) g.rotate(angle)
        g.scale(kind.scale, kind.scale)

        g.save()
        g.scale(0.5f + 0.5f * flap, 1f)
        when (kind) {
            EnemyKind.BAT -> { g.fillPoly(BAT_WING_L, p.wing); g.fillPoly(BAT_WING_R, p.wing) }
            EnemyKind.IMP -> { g.fillPoly(IMP_WING_L, p.wing); g.fillPoly(IMP_WING_R, p.wing) }
            else -> { g.fillPoly(GARG_WING_L, p.wing); g.fillPoly(GARG_WING_R, p.wing) }
        }
        g.restore()

        g.fillCircle(0f, 1.5f, 5f, p.body)
        g.fillCircle(0f, 2.6f, 2.8f, p.belly)
        g.fillCircle(0f, -4f, 3.8f, p.body)
        when (kind) {
            EnemyKind.BAT -> { g.fillPoly(EAR_L, p.horn); g.fillPoly(EAR_R, p.horn) }
            EnemyKind.IMP -> { g.fillPoly(HORN_S_L, p.horn); g.fillPoly(HORN_S_R, p.horn) }
            EnemyKind.HORNED -> { g.fillPoly(HORN_B_L, p.horn); g.fillPoly(HORN_B_R, p.horn) }
            EnemyKind.DREAD -> g.fillPoly(CROWN, p.horn)
        }
        if (kind == EnemyKind.DREAD || kind == EnemyKind.HORNED) {
            val a = 0.25f + 0.2f * sin(t * 5f)
            g.fillCircle(-1.5f, -4.3f, 2.4f, withAlpha(p.eye, a))
            g.fillCircle(1.5f, -4.3f, 2.4f, withAlpha(p.eye, a))
        }
        g.fillCircle(-1.5f, -4.3f, 1f, p.eye)
        g.fillCircle(1.5f, -4.3f, 1f, p.eye)
        g.fillCircle(-2.2f, 6.3f, 1.1f, p.wing)
        g.fillCircle(2.2f, 6.3f, 1.1f, p.wing)
        g.restore()
    }

    fun bolt(g: Gfx, x: Float, y: Float, @Suppress("UNUSED_PARAMETER") t: Float) {
        g.fillCircle(x, y + 11f, 2f, 0x446FF3FF)
        g.fillCircle(x, y + 6f, 3f, 0x886FF3FF.toInt())
        g.fillCircle(x, y, 6.5f, 0x446FF3FF)
        g.fillCircle(x, y, 3.3f, 0xFFBFFBFF.toInt())
        g.fillCircle(x, y, 1.6f, 0xFFFFFFFF.toInt())
    }

    fun ember(g: Gfx, x: Float, y: Float, t: Float) {
        val flick = 0.8f + 0.2f * sin(t * 30f + x)
        g.fillCircle(x, y - 5f, 1.6f, 0x88FF5A1F.toInt())
        g.fillCircle(x, y, 5f * flick, 0x44FF7A1F)
        g.fillCircle(x, y, 2.6f, 0xFFFF9A3C.toInt())
        g.fillCircle(x, y - 0.5f, 1.2f, 0xFFFFF0B8.toInt())
    }

    fun rune(g: Gfx, x: Float, y: Float, t: Float) {
        g.fillCircle(x, y, 11f + sin(t * 6f), 0x335CFFB0)
        g.save()
        g.translate(x, y)
        g.rotate(t * 120f)
        g.fillPoly(DIAMOND, 0xFF5CFFB0.toInt())
        g.fillPoly(DIAMOND_IN, 0xFF1E6B4C.toInt())
        g.restore()
    }

    // ---------------------------------------------------------------- HUD

    /** Rounded button background centered on (cx, cy). Use an opaque color. */
    fun pill(g: Gfx, cx: Float, cy: Float, w: Float, h: Float, color: Int) {
        val r = h / 2
        g.fillRect(cx - w / 2 + r, cy - r, w - 2 * r, h, color)
        g.fillCircle(cx - w / 2 + r, cy, r, color)
        g.fillCircle(cx + w / 2 - r, cy, r, color)
    }

    fun pauseButton(g: Gfx, x: Float, y: Float) {
        g.fillCircle(x, y, 15f, 0x26FFFFFF)
        g.fillRect(x - 5f, y - 7f, 3.5f, 14f, 0xD9FFFFFF.toInt())
        g.fillRect(x + 1.5f, y - 7f, 3.5f, 14f, 0xD9FFFFFF.toInt())
    }

    fun hatIcon(g: Gfx, x: Float, y: Float) {
        g.save()
        g.translate(x, y)
        g.fillPoly(HAT_ICON, 0xFF8E6BFF.toInt())
        g.fillRect(-7f, 3f, 14f, 2.2f, 0xFF6B4FD0.toInt())
        g.fillCircle(0.8f, -1.5f, 1f, 0xFFFFD25A.toInt())
        g.restore()
    }

    fun pennant(g: Gfx, x: Float, y: Float, big: Boolean) {
        val top = if (big) y - 10f else y - 8f
        g.line(x, y + 6f, x, top, 1.2f, 0xFFD8D0E8.toInt())
        tmp[0] = x; tmp[1] = top
        tmp[2] = x + if (big) 11f else 8f; tmp[3] = top + if (big) 4f else 3f
        tmp[4] = x; tmp[5] = top + if (big) 8f else 6f
        g.fillPoly(tmp, if (big) 0xFFFFD25A.toInt() else 0xFFE0475A.toInt())
    }
}
