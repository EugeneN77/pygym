package bridgehold

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class BattleClockTest {
    @Test
    fun `any steady frame rate runs sixty steps a second`() {
        for (rate in listOf(30, 60, 90, 120, 144)) {
            val clock = BattleClock()
            val steps = (1..rate * 10).sumOf { clock.advance(1f / rate) }
            assertTrue(steps in 599..601, "$steps steps in ten seconds at $rate frames a second")
        }
    }

    @Test
    fun `a five second frame runs at most four steps and owes nothing`() {
        val clock = BattleClock()
        assertEquals(4, clock.advance(5f))
        assertTrue(clock.advance(1 / 60f) <= 2)
    }

    @Test
    fun `ahead says how far the picture is past the last step`() {
        val clock = BattleClock()
        clock.advance(1 / 120f)
        assertEquals(1 / 120f, clock.ahead, 0.0005f)
        clock.advance(1 / 120f + 0.0001f)
        assertEquals(0f, clock.ahead, 0.0005f)
    }

    @Test
    fun `uneven timing on a 60 hertz screen still gives one step per frame`() {
        val clock = BattleClock()
        val jitter = listOf(0.0011f, -0.0014f, 0.0004f, -0.0002f, 0.0018f, -0.0017f)
        for (frame in 0 until 600) {
            assertEquals(1, clock.advance(1 / 60f + jitter[frame % jitter.size]), "frame $frame")
            assertEquals(0f, clock.ahead, 0.0001f)
        }
    }
}
