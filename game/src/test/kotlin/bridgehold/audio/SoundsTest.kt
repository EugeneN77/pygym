package bridgehold.audio

import bridgehold.rules.EventKind
import bridgehold.rules.Events
import com.badlogic.gdx.files.FileHandle
import java.io.File
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class SoundsTest {
    private val played = ArrayList<String>()
    private val sounds = Sounds { name, _, _ -> played += name }

    private fun events(count: Int, vararg kinds: EventKind) = Events().apply {
        repeat(count) { for (kind in kinds) add(kind, 0f, 10f, 1f) }
    }

    @Test
    fun `a mass kill plays a few sounds, not hundreds`() {
        sounds.onEvents(events(500, EventKind.ZOMBIE_DIED, EventKind.GATE_HIT, EventKind.SOLDIER_LOST, EventKind.ICE_HIT, EventKind.CARD_TAKEN), 0f)
        assertTrue(played.size in 1..Sounds.MOST_AT_ONCE, "$played")
    }

    @Test
    fun `at most twenty sounds in any second`() {
        for (step in 0 until 120) {
            sounds.onEvents(events(5, EventKind.VOLLEY, EventKind.ZOMBIE_DIED, EventKind.GATE_HIT, EventKind.SOLDIER_LOST), step / 60f)
        }
        assertTrue(played.size <= 40, "${played.size} in two seconds")
    }

    @Test
    fun `important sounds are never crowded out`() {
        for (step in 0 until 60) sounds.onEvents(events(5, EventKind.VOLLEY, EventKind.ZOMBIE_DIED, EventKind.GATE_HIT), step / 60f)
        for (kind in listOf(EventKind.WON, EventKind.LOST, EventKind.BOSS_DIED, EventKind.ICE_BROKEN)) {
            played.clear()
            sounds.onEvents(events(5, EventKind.ZOMBIE_DIED, EventKind.GATE_HIT, kind), 1f)
            assertTrue(Sounds.nameOf(kind) in played, "$kind: $played")
        }
    }

    @Test
    fun `nothing plays when sound is off`() {
        sounds.enabled = false
        sounds.onEvents(events(5, *EventKind.entries.toTypedArray()), 0f)
        sounds.click()
        assertEquals(emptyList<String>(), played)
    }

    @Test
    fun `every sound has a file`() {
        for (name in Sounds.names()) assertTrue(FileHandle(File("../assets/sound/$name.wav")).exists(), name)
    }
}
