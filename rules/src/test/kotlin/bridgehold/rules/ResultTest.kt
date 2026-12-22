package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class ResultTest {
    @Test
    fun `win when the horde is dead`() {
        val battle = Battle(oneWave(squad = 30, zombies = 5, startDepth = 12f, speed = 1f))
        battle.runUntil(15f) { result != Result.PLAYING }
        assertEquals(Result.WON, battle.result)
        assertEquals(1f, battle.progress)
    }

    @Test
    fun `lose when the squad is gone`() {
        val battle = Battle(oneWave(squad = 3, zombies = 10, health = 1e6f))
        battle.runUntil(15f) { result != Result.PLAYING }
        assertEquals(Result.LOST, battle.result)
        assertEquals(0, battle.squad.count)
        assertEquals(0, battle.stars)
    }

    @Test
    fun `boss level is not won until the boss is dead`() {
        val battle = Battle(oneWave(squad = 300, zombies = 5, startDepth = 6f, speed = 1f, boss = 2000))
        battle.runUntil(15f) { horde.size == 0 }
        assertEquals(Result.PLAYING, battle.result)
        battle.boss!!.depth = 55f
        battle.runUntil(60f) { result != Result.PLAYING }
        assertEquals(Result.WON, battle.result)
        assertEquals(1, battle.eventsOf(EventKind.BOSS_DIED))
    }

    @Test
    fun `last soldier and last zombie dying together is one loss`() {
        val battle = Battle(oneWave(squad = 1, zombies = 1, health = 1e6f))
        var ends = 0
        repeat(600) {
            battle.step()
            ends += battle.eventsOf(EventKind.WON) + battle.eventsOf(EventKind.LOST)
        }
        assertEquals(Result.LOST, battle.result)
        assertEquals(1, ends)
    }

    @Test
    fun `nothing changes after a result`() {
        val battle = Battle(oneWave(squad = 3, zombies = 10, health = 1e6f))
        battle.runUntil(15f) { result != Result.PLAYING }
        battle.step()
        val before = battle.fingerprint()
        battle.run(5f)
        assertEquals(before, battle.fingerprint())
        assertEquals(0, battle.events.size)
    }

    @Test
    fun `stars follow soldiers left`() {
        fun starsWith(squad: Int): Int {
            val battle = Battle(oneWave(squad, zombies = 1, startDepth = 12f, speed = 1f))
            battle.runUntil(15f) { result != Result.PLAYING }
            return battle.stars
        }
        assertEquals(listOf(1, 1, 2, 2, 3), listOf(5, 9, 10, 19, 20).map(::starsWith))
    }

    @Test
    fun `same inputs give the same battle`() {
        fun played(): Int {
            val battle = Battle(Levels.all[24])
            repeat(3000) {
                battle.targetU = if (it / 200 % 2 == 0) -1.4f else 0.2f
                battle.step()
            }
            return battle.fingerprint()
        }
        assertEquals(played(), played())
    }

    private fun Battle.fingerprint(): Int = listOf(
        squad.count, squad.u, result, seconds, lanes.ice?.shownHealth, boss?.shownHealth, boss?.depth,
        horde.size, horde.u.contentHashCode(), horde.depth.contentHashCode(), horde.health.contentHashCode(),
        bullets.size, bullets.u.contentHashCode(), bullets.depth.contentHashCode(),
        lanes.cards.map { it.depth },
    ).hashCode()
}
