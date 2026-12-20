package app.blokkies.ui.page

import app.blokkies.ui.page.Action.InkCancel
import app.blokkies.ui.page.Action.InkEnd
import app.blokkies.ui.page.Action.InkMove
import app.blokkies.ui.page.Action.InkStart
import app.blokkies.ui.page.Action.Pan
import app.blokkies.ui.page.Action.Pinch
import app.blokkies.ui.page.Action.Tap
import app.blokkies.ui.page.PKind.PEN
import app.blokkies.ui.page.PKind.TOUCH
import app.blokkies.ui.page.Phase.DOWN
import app.blokkies.ui.page.Phase.HOVER
import app.blokkies.ui.page.Phase.MOVE
import app.blokkies.ui.page.Phase.UP
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class InputRouterTest {
    private fun ev(id: Long, kind: PKind, phase: Phase, x: Float, y: Float, t: Long = 0) = PointerEv(id, kind, phase, x, y, t)

    @Test
    fun penInks() {
        val r = InputRouter()
        assertTrue(r.onEvent(ev(1, PEN, DOWN, 10f, 10f)).single() is InkStart)
        assertTrue(r.onEvent(ev(1, PEN, MOVE, 12f, 15f)).single() is InkMove)
        assertTrue(r.onEvent(ev(1, PEN, UP, 12f, 15f)).single() is InkEnd)
    }

    @Test
    fun touchTapVsPan() {
        val r = InputRouter()
        assertEquals(emptyList<Action>(), r.onEvent(ev(1, TOUCH, DOWN, 100f, 100f)))
        r.onEvent(ev(1, TOUCH, MOVE, 103f, 102f))
        assertEquals(listOf(Tap(100f, 100f)), r.onEvent(ev(1, TOUCH, UP, 103f, 102f)))

        r.onEvent(ev(2, TOUCH, DOWN, 100f, 100f))
        assertEquals(listOf(Pan(20f, 0f)), r.onEvent(ev(2, TOUCH, MOVE, 120f, 100f)))
        assertEquals(listOf(Pan(5f, 5f)), r.onEvent(ev(2, TOUCH, MOVE, 125f, 105f)))
        assertEquals(emptyList<Action>(), r.onEvent(ev(2, TOUCH, UP, 125f, 105f)))
    }

    @Test
    fun twoFingersPinch() {
        val r = InputRouter()
        r.onEvent(ev(1, TOUCH, DOWN, 100f, 100f))
        r.onEvent(ev(2, TOUCH, DOWN, 200f, 100f))
        val out = r.onEvent(ev(2, TOUCH, MOVE, 300f, 100f))
        val pinch = out.filterIsInstance<Pinch>().single()
        assertEquals(2f, pinch.factor, 1e-5f)
        assertEquals(200f, pinch.cx, 1e-5f)
        assertEquals(listOf(Pan(50f, 0f)), out.filterIsInstance<Pan>())
        assertTrue(out.none { it is Tap })
        assertTrue(r.onEvent(ev(1, TOUCH, UP, 100f, 100f)).none { it is Tap })
    }

    @Test
    fun ignoresTouchWhilePenActive() {
        val r = InputRouter()
        r.onEvent(ev(1, PEN, DOWN, 10f, 10f, t = 0))
        assertEquals(emptyList<Action>(), r.onEvent(ev(5, TOUCH, DOWN, 300f, 300f, t = 10)))
        assertEquals(emptyList<Action>(), r.onEvent(ev(5, TOUCH, MOVE, 350f, 300f, t = 20)))
        assertEquals(emptyList<Action>(), r.onEvent(ev(5, TOUCH, UP, 350f, 300f, t = 30)))
        assertTrue(r.onEvent(ev(1, PEN, UP, 10f, 10f, t = 40)).single() is InkEnd)

        r.onEvent(ev(1, PEN, HOVER, 10f, 10f, t = 1000))
        assertEquals("palm right after hover", emptyList<Action>(), r.onEvent(ev(6, TOUCH, DOWN, 300f, 300f, t = 1200)).also { r.onEvent(ev(6, TOUCH, UP, 300f, 300f, t = 1210)) })
        r.onEvent(ev(7, TOUCH, DOWN, 300f, 300f, t = 1400))
        assertEquals(listOf(Tap(300f, 300f)), r.onEvent(ev(7, TOUCH, UP, 300f, 300f, t = 1410)))
    }

    @Test
    fun fingerWritesMakesTouchInk() {
        val r = InputRouter(fingerWrites = true)
        assertTrue(r.onEvent(ev(1, TOUCH, DOWN, 10f, 10f)).single() is InkStart)
        assertTrue(r.onEvent(ev(1, TOUCH, MOVE, 30f, 10f)).single() is InkMove)
        assertTrue(r.onEvent(ev(1, TOUCH, UP, 30f, 10f)).single() is InkEnd)
    }

    @Test
    fun secondFingerCancelsFingerInk() {
        val r = InputRouter(fingerWrites = true)
        r.onEvent(ev(1, TOUCH, DOWN, 10f, 10f))
        assertEquals(listOf(InkCancel), r.onEvent(ev(2, TOUCH, DOWN, 100f, 10f)))
        assertTrue(r.onEvent(ev(2, TOUCH, MOVE, 200f, 10f)).any { it is Pinch })
    }
}
