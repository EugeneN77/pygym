package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class BridgeTest {
    @Test
    fun `worldX and uAt undo each other`() {
        for (depth in listOf(0f, 14f, 44f)) {
            var u = -1.8f
            while (u <= 1.8f) {
                assertEquals(u, Bridge.uAt(Bridge.worldX(u, depth), depth), 0.0005f, "u=$u depth=$depth")
                u += 0.05f
            }
        }
    }

    @Test
    fun `worldX is continuous at the lane edge`() {
        for (depth in listOf(0f, 14f, 44f)) for (side in listOf(-1f, 1f)) {
            val inside = Bridge.worldX(side * 0.9999f, depth)
            val outside = Bridge.worldX(side * 1.0001f, depth)
            assertEquals(inside, outside, 0.003f)
        }
    }

    @Test
    fun `the middle lane widens with distance`() {
        assertEquals(2.3f, Bridge.halfWidth(0f), 1e-4f)
        assertEquals(2.3f + 0.165f * 44f, Bridge.halfWidth(44f), 1e-4f)
    }
}
