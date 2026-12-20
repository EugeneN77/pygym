package app.blokkies.ui.page

import kotlin.math.max
import kotlin.math.min

/** A rectangle in world units. */
data class WRect(val l: Float, val t: Float, val r: Float, val b: Float)

/** Maps the page (world units) to the screen: screen = world * scale + offset. */
data class ViewTransform(val scale: Float, val ox: Float, val oy: Float) {
    fun toWorld(px: Float, py: Float): Pair<Float, Float> = Pair((px - ox) / scale, (py - oy) / scale)

    fun pan(dx: Float, dy: Float) = copy(ox = ox + dx, oy = oy + dy)

    /** Zooms by [f] around the screen point (px, py), which stays over the same spot on the page. */
    fun zoomAt(f: Float, px: Float, py: Float, minScale: Float, maxScale: Float): ViewTransform {
        val ns = (scale * f).coerceIn(minScale, maxScale)
        return ViewTransform(ns, px - (px - ox) * (ns / scale), py - (py - oy) * (ns / scale))
    }

    /** Keeps at least [margin] pixels of the page on screen. */
    fun clamp(vw: Float, vh: Float, margin: Float = 80f) = copy(
        ox = ox.coerceIn(margin - Page.W * scale, max(margin - Page.W * scale, vw - margin)),
        oy = oy.coerceIn(margin - Page.H * scale, max(margin - Page.H * scale, vh - margin)),
    )

    /**
     * Moves (and optionally zooms) so the current [word] is on screen with a [margin]. A word
     * too long for the screen is cut down to the squares around the cursor at (cx, cy).
     */
    fun revealing(word: WRect, cx: Float, cy: Float, vw: Float, vh: Float, margin: Float = 24f, targetScale: Float? = null): ViewTransform {
        val s = targetScale ?: scale
        var tx = if (targetScale == null) ox else vw / 2 - cx * s
        var ty = if (targetScale == null) oy else vh / 2 - cy * s
        fun axis(a0In: Float, a1In: Float, c: Float, tIn: Float, size: Float): Float {
            var a0 = a0In; var a1 = a1In; var t = tIn
            if ((a1 - a0) * s > size - 2 * margin) { a0 = c - Page.S; a1 = c + Page.S }
            if (a0 * s + t < margin) t = margin - a0 * s
            if (a1 * s + t > size - margin) t = size - margin - a1 * s
            return t
        }
        tx = axis(word.l, word.r, cx, tx, vw)
        ty = axis(word.t, word.b, cy, ty, vh)
        return ViewTransform(s, tx, ty)
    }

    companion object {
        fun fitScale(vw: Float, vh: Float) = 0.96f * min(vw / Page.W, vh / Page.H)

        /** The whole page, centred. */
        fun fit(vw: Float, vh: Float): ViewTransform {
            val s = fitScale(vw, vh)
            return ViewTransform(s, (vw - Page.W * s) / 2, (vh - Page.H * s) / 2)
        }
    }
}
