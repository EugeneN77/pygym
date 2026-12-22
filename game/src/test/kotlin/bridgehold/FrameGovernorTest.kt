package bridgehold

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class FrameGovernorTest {
    private val governor = FrameGovernor()

    private fun run(seconds: Float, rate: Int) = repeat((seconds * rate).toInt()) { governor.frame(1f / rate) }

    @Test
    fun `steady speed keeps full detail`() {
        for (rate in listOf(60, 90, 120)) run(30f, rate)
        assertEquals(0, governor.detail)
    }

    @Test
    fun `two seconds at 30 frames a second lowers detail one step`() {
        run(2.2f, 30)
        assertEquals(1, governor.detail)
    }

    @Test
    fun `a phone that stays slow ends at the lightest setting`() {
        run(60f, 25)
        assertEquals(3, governor.detail)
    }

    @Test
    fun `one long frame changes nothing`() {
        run(5f, 60)
        governor.frame(0.2f)
        governor.frame(12f)
        run(5f, 60)
        assertEquals(0, governor.detail)
    }

    @Test
    fun `detail never bounces back and forth`() {
        var changes = 0
        var before = governor.detail
        repeat(60) {
            run(1f, if (it % 2 == 0) 60 else 30)
            if (governor.detail != before) changes++
            assertTrue(governor.detail >= before)
            before = governor.detail
        }
        assertTrue(changes <= 3)
    }
}
