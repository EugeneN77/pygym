package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class BossTest {
    @Test
    fun `boss walks behind the last wave`() {
        val battle = Battle(oneWave(squad = 5, zombies = 10, startDepth = 30f, speed = 0f, boss = 500))
        battle.step()
        val boss = battle.boss!!
        assertTrue((0 until battle.horde.size).all { battle.horde.depth[it] < boss.depth })
    }

    @Test
    fun `boss steps onto the bridge only after the whole horde has`() {
        for (level in Levels.all.filter { it.bossHealth > 0 }) {
            val battle = Battle(level)
            while (battle.result == Result.PLAYING && battle.boss!!.depth > Bridge.FAR_DEPTH) battle.step()
            // Nobody shoots here, so the squad may be overrun first. Then there is nothing to check.
            if (battle.result == Result.PLAYING) assertEquals(0, battle.horde.waiting, "level ${level.number}")
        }
        val slow = Battle(quietLevel(squad = 500, boss = 100).copy(waveHealth = List(4) { 1f }, rowsPerWave = 12, hordeSpeed = 1.2f, startDepth = 40f))
        slow.runUntil(60f) { boss!!.depth <= Bridge.FAR_DEPTH }
        assertEquals(0, slow.horde.waiting)
    }

    @Test
    fun `boss turns gates grey`() {
        val battle = Battle(oneWave(1, 1, startDepth = 12f, speed = 0f, boss = 100_000).copy(gates = listOf(5, 20)))
        battle.runUntil(5f) { horde.size == 0 }
        battle.boss!!.depth = 20f
        battle.step()
        assertTrue(battle.gates[0].lit)
        assertFalse(battle.gates[1].lit)
    }

    @Test
    fun `boss swing removes a quarter of the squad`() {
        val battle = Battle(oneWave(squad = 100, zombies = 1, speed = 1f, boss = 1_000_000))
        battle.runUntil(5f) { horde.size == 0 }
        val before = battle.squad.count
        battle.boss!!.depth = 2f
        battle.runUntil(5f) { eventsOf(EventKind.BOSS_SWING) == 1 }
        assertEquals(before - (before + 3) / 4, battle.squad.count)
    }

    @Test
    fun `boss swing always removes at least one soldier`() {
        val battle = Battle(oneWave(squad = 1, zombies = 1, startDepth = 20f, speed = 1f, boss = 1_000_000))
        battle.runUntil(10f) { horde.size == 0 }
        battle.boss!!.depth = 2f
        battle.runUntil(5f) { result != Result.PLAYING }
        assertEquals(0, battle.squad.count)
        assertEquals(Result.LOST, battle.result)
    }

    @Test
    fun `one volley takes at most a sixtieth of the boss's health`() {
        val battle = Battle(oneWave(squad = 100_000, zombies = 1, startDepth = 10f, speed = 0f, boss = 6000))
        battle.runUntil(5f) { boss!!.shownHealth < 6000 }
        battle.run(0.2f)
        assertEquals(5900, battle.boss!!.shownHealth)
    }

    @Test
    fun `no boss without boss health`() {
        assertNull(Battle(quietLevel()).boss)
    }
}
