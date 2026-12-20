package app.blokkies.ui.page

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ViewTransformTest {
    private val vw = 400f
    private val vh = 560f

    @Test
    fun fitCentres() {
        val t = ViewTransform.fit(vw, vh)
        assertEquals(0.96f * minOf(vw / Page.W, vh / Page.H), t.scale, 1e-5f)
        assertEquals(vw / 2, t.ox + Page.W * t.scale / 2, 0.01f)
        assertEquals(vh / 2, t.oy + Page.H * t.scale / 2, 0.01f)
    }

    @Test
    fun zoomKeepsPointFixed() {
        val t = ViewTransform.fit(vw, vh)
        val before = t.toWorld(120f, 300f)
        val z = t.zoomAt(2.5f, 120f, 300f, 0.1f, 10f)
        val after = z.toWorld(120f, 300f)
        assertEquals(before.first, after.first, 0.01f)
        assertEquals(before.second, after.second, 0.01f)
        assertEquals(t.scale * 2.5f, z.scale, 1e-5f)
    }

    @Test
    fun zoomRespectsLimits() {
        val t = ViewTransform(1f, 0f, 0f)
        assertEquals(5.5f, t.zoomAt(100f, 0f, 0f, 0.5f, 5.5f).scale, 1e-6f)
        assertEquals(0.5f, t.zoomAt(0.01f, 0f, 0f, 0.5f, 5.5f).scale, 1e-6f)
    }

    @Test
    fun clampKeepsPageVisible() {
        val t = ViewTransform(2f, -5000f, 9000f).clamp(vw, vh)
        assertTrue("page right edge on screen", t.ox + Page.W * t.scale >= 80f - 0.01f)
        assertTrue("page top edge on screen", t.oy <= vh - 80f + 0.01f)
    }

    @Test
    fun revealMovesWordIntoView() {
        val t = ViewTransform(2f, 0f, 0f)
        // A word far down-right of the screen at this zoom.
        val word = WRect(Page.GX + 10 * Page.S, Page.GY + 18 * Page.S, Page.GX + 14 * Page.S, Page.GY + 19 * Page.S)
        val cx = Page.GX + 10.5f * Page.S
        val cy = Page.GY + 18.5f * Page.S
        val r = t.revealing(word, cx, cy, vw, vh)
        assertEquals(2f, r.scale, 0f)
        assertTrue(word.l * r.scale + r.ox >= 24f - 0.01f)
        assertTrue(word.r * r.scale + r.ox <= vw - 24f + 0.01f || cx * r.scale + r.ox in 0f..vw)
        assertTrue(word.b * r.scale + r.oy <= vh - 24f + 0.01f)
        assertTrue(word.t * r.scale + r.oy >= 24f - 0.01f)
    }

    @Test
    fun revealCanZoomToTarget() {
        val t = ViewTransform.fit(vw, vh)
        val word = WRect(Page.GX, Page.GY, Page.GX + 3 * Page.S, Page.GY + Page.S)
        val r = t.revealing(word, Page.GX + 20f, Page.GY + 20f, vw, vh, targetScale = 46f / Page.S)
        assertEquals(46f / Page.S, r.scale, 1e-5f)
    }
}
