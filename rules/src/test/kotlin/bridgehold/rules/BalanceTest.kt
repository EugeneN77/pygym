package bridgehold.rules

import java.util.stream.IntStream
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** Plays the real levels with scripted players. */
class BalanceTest {
    private val levels = Levels.all

    /** Runs [check] for every level at once on all cores and returns the results in level order. */
    private fun <T> forLevels(from: Int = 1, check: (LevelSpec) -> T): List<T> =
        IntStream.rangeClosed(from, 30).parallel().mapToObj { check(levels[it - 1]) }.toList()

    @Test
    fun `sensible player wins every level`() {
        val lost = forLevels { it.number to play(it, SensiblePlayer()).result }.filter { it.second != Result.WON }
        assertEquals(emptyList<Any>(), lost)
    }

    @Test
    fun `levels last 40 to 110 seconds for the sensible player`() {
        val off = forLevels { it.number to play(it, SensiblePlayer()).seconds }.filter { it.second !in 40f..110f }
        assertEquals(emptyList<Any>(), off)
    }

    @Test
    fun `no parked position wins from level 6 on`() {
        val wins = forLevels(from = 6) { level ->
            (-15..15).map { it / 10f }.filter { play(level, ParkedPlayer(it)).result == Result.WON }
                .map { "level ${level.number} at u=$it" }
        }.flatten()
        assertEquals(emptyList<String>(), wins)
    }

    @Test
    fun `there is no long wait with nothing to fight`() {
        val quiet = forLevels { level ->
            val battle = Battle(level)
            val player = SensiblePlayer()
            var empty = 0
            while (battle.result == Result.PLAYING) {
                battle.targetU = player.targetU(battle)
                battle.step()
                val bossNear = battle.boss?.let { it.alive && it.depth < Bridge.FAR_DEPTH } ?: false
                if (battle.horde.size < 25 && !bossNear) empty++
            }
            level.number to empty / 60
        }.filter { it.second > 12 }
        assertEquals(emptyList<Any>(), quiet)
    }

    @Test
    fun `slow player still wins levels 1 to 5`() {
        val results = (1..5).map { play(levels[it - 1], SensiblePlayer(reactionSeconds = 0.8f)).result }
        assertEquals(List(5) { Result.WON }, results)
    }

    @Test
    fun `levels get harder`() {
        val spare = forLevels { spareToughness(it) }
        val thirds = spare.chunked(10).map { it.average() }
        assertTrue(thirds[0] > thirds[1] && thirds[1] > thirds[2], "spare toughness by bridge: $thirds")
    }

    @Test
    fun `three stars can be earned on every level`() {
        val short = forLevels { it.number to play(it, SensiblePlayer()).stars }.filter { it.second < 3 }
        assertEquals(emptyList<Any>(), short)
    }

    @Test
    fun `the bridge is never too full for the horde`() {
        val full = forLevels { level ->
            val battle = Battle(level)
            var most = 0
            val player = ParkedPlayer(0f)
            while (battle.result == Result.PLAYING && battle.seconds < 60f) {
                battle.targetU = player.targetU(battle)
                battle.step()
                most = maxOf(most, battle.horde.size)
            }
            level.number to most
        }.filter { it.second > 1300 }
        assertEquals(emptyList<Any>(), full)
    }
}
