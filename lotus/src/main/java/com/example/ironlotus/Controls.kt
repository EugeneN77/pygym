package com.example.ironlotus

import kotlin.math.hypot
import kotlin.math.min

data class Pt(val x: Float, val y: Float)
data class Box(val left: Float, val top: Float, val right: Float, val bottom: Float)
data class Circle(val x: Float, val y: Float, val r: Float)

/**
 * Screen layout and touch reading for a [width] x [height] landscape view. The game image is integer-scaled and
 * centred; the stick sits bottom-left and PUNCH/KICK bottom-right, in the side margins when they are wide enough.
 * Any touch on the left half steers relative to the stick's centre, so the thumb never has to find it exactly.
 */
class Controls(val width: Int, val height: Int, density: Float) {
    val scale: Int = maxOf(1, min(width / SCREEN_W, height / SCREEN_H))
    val game: Box
    val pad: Circle
    val punch: Circle
    val kick: Circle

    init {
        val gw = SCREEN_W * scale
        val gh = SCREEN_H * scale
        val gl = (width - gw) / 2f
        val gt = (height - gh) / 2f
        game = Box(gl, gt, gl + gw, gt + gh)
        var r = min(height * 0.17f, 90f * density)
        val inMargin = gl >= r * 1.9f
        if (inMargin) r = min(r, gl / 2.3f)
        val cx = if (inMargin) gl / 2f else 16f * density + r * 1.15f
        val cy = height - r * 1.3f
        pad = Circle(cx, cy, r)
        val rb = if (inMargin) min(r * 0.55f, gl / 4.6f) else r * 0.55f
        val bx = width - cx
        punch = Circle(bx - rb * 1.15f, cy + rb * 0.35f, rb)
        kick = Circle(bx + rb * 1.15f, cy - rb * 0.35f, rb)
    }

    /** Held controls from the current touch points. */
    fun read(points: Collection<Pt>): Input {
        var h = 0
        var v = 0
        var p = false
        var k = false
        for (pt in points) {
            if (pt.x < width / 2f) {
                val dx = pt.x - pad.x
                val dy = pt.y - pad.y
                val len = hypot(dx, dy)
                if (len < pad.r * DEADZONE) continue
                val nx = dx / len
                val ny = dy / len
                h = if (nx > SECTOR) 1 else if (nx < -SECTOR) -1 else 0
                v = if (ny < -SECTOR) 1 else if (ny > SECTOR) -1 else 0
            } else {
                val dp = hypot(pt.x - punch.x, pt.y - punch.y)
                val dk = hypot(pt.x - kick.x, pt.y - kick.y)
                if (min(dp, dk) > punch.r * REACH) continue
                if (dp <= dk) p = true else k = true
            }
        }
        return Input(h = h, v = v, punch = p, kick = k)
    }

    /** Menus accept a touch anywhere. */
    fun tapped(points: Collection<Pt>) = points.isNotEmpty()

    private companion object {
        const val DEADZONE = 0.22f
        const val SECTOR = 0.38f // sin(22.5°): eight equal sectors.
        const val REACH = 1.35f
    }
}
