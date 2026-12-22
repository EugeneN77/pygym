package bridgehold.render

import bridgehold.rules.EventKind
import bridgehold.rules.Events
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class EffectsTest {
    private val effects = Effects()

    private fun events(count: Int, kind: EventKind, u: Float = 0f, depth: Float = 20f, value: Int = 1) = Events().apply {
        repeat(count) { add(kind, u, depth, value.toFloat()) }
    }

    @Test
    fun `a thousand deaths at once stay within the limits`() {
        repeat(5) {
            effects.onEvents(events(1000, EventKind.ZOMBIE_DIED))
            effects.onEvents(events(1000, EventKind.GATE_HIT))
        }
        assertTrue(effects.bits.size in 1..Effects.MOST_BITS)
        assertTrue(effects.ghosts.size in 1..Effects.MOST_GHOSTS)
    }

    @Test
    fun `everything fades away`() {
        for (kind in EventKind.entries) effects.onEvents(events(3, kind))
        repeat(60 * 6) { effects.update(1 / 60f) }
        assertEquals(0, effects.bits.size)
        assertEquals(0, effects.ghosts.size)
        assertEquals(0, effects.pops.size)
        assertEquals(0f, effects.shake, 0.001f)
    }

    @Test
    fun `cards pop their value and quick pickups join into one number`() {
        effects.onEvents(events(1, EventKind.CARD_TAKEN, depth = 0f))
        assertEquals("+1", effects.pops.single().text)
        effects.update(0.1f)
        effects.onEvents(events(1, EventKind.CARD_TAKEN, depth = 0f))
        assertEquals("+2", effects.pops.single().text)
        effects.onEvents(events(1, EventKind.CARD_TAKEN, depth = 0f, value = -10))
        assertEquals(listOf("+2", "-10"), effects.pops.map { it.text })
    }

    @Test
    fun `only the boss and breaking ice shake the camera`() {
        effects.onEvents(events(50, EventKind.ZOMBIE_DIED))
        assertEquals(0f, effects.shake)
        effects.onEvents(events(1, EventKind.ICE_BROKEN))
        assertTrue(effects.shake > 0f)
    }

    @Test
    fun `clear removes everything at once`() {
        effects.onEvents(events(10, EventKind.BOSS_DIED))
        effects.clear()
        assertEquals(0, effects.bits.size + effects.ghosts.size + effects.pops.size)
        assertEquals(0f, effects.shake)
    }
}
