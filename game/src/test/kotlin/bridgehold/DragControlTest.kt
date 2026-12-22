package bridgehold

import bridgehold.rules.Bridge
import bridgehold.rules.Squad
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class DragControlTest {
    /** One pixel moves the squad 0.01 world units. */
    private val drag = DragControl().apply { reach = 0.01f }

    @Test
    fun `touching does not move the squad, dragging does`() {
        drag.down(0, 900f, 0f)
        assertEquals(0f, drag.moved(0, 900f)!!, 0.001f)
        assertEquals(Bridge.uAt(1f, 0f), drag.moved(0, 1000f)!!, 0.001f)
        assertEquals(Bridge.uAt(-1f, 0f), drag.moved(0, 800f)!!, 0.001f)
    }

    @Test
    fun `a second finger is ignored`() {
        drag.down(0, 100f, 0f)
        drag.down(1, 900f, 0f)
        assertNull(drag.moved(1, 500f))
        assertEquals(Bridge.uAt(0.5f, 0f), drag.moved(0, 150f)!!, 0.001f)
        drag.up(1)
        assertEquals(Bridge.uAt(0.6f, 0f), drag.moved(0, 160f)!!, 0.001f)
    }

    @Test
    fun `lifting and touching elsewhere does not jump`() {
        drag.down(0, 100f, 0f)
        val u = drag.moved(0, 180f)!!
        drag.up(0)
        assertNull(drag.moved(0, 700f))
        drag.down(0, 700f, u)
        assertEquals(u, drag.moved(0, 700f)!!, 0.001f)
    }

    @Test
    fun `turning back at the edge reacts at once`() {
        drag.down(0, 0f, 0f)
        assertEquals(Squad.MAX_U, drag.moved(0, 5000f)!!, 0.001f)
        assertTrue(drag.moved(0, 4950f)!! < Squad.MAX_U)
    }

    @Test
    fun `letting go of everything stops a drag`() {
        drag.down(0, 0f, 0f)
        drag.release()
        assertNull(drag.moved(0, 50f))
        drag.down(3, 200f, 0f)
        assertEquals(0f, drag.moved(3, 200f)!!, 0.001f)
    }
}
