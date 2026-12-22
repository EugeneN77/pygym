package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class HordeTest {
    @Test
    fun `zombie reaching the squad removes one soldier and dies`() {
        val battle = Battle(quietLevel(squad = 10).copy(hordeSpeed = 2f))
        battle.horde.add(0f, 1.2f, ZombieKind.WALKER, 1e6f)
        battle.runUntil(3f) { eventsOf(EventKind.SOLDIER_LOST) == 1 }
        assertEquals(9, battle.squad.count)
        assertEquals(1, battle.horde.size, "only the far zombie is left")
    }

    @Test
    fun `zombies close in on the squad so none slip past`() {
        for (u in listOf(-1.4f, 0f, 1.4f)) {
            val battle = Battle(oneWave(squad = 100, zombies = 20, health = 1e6f, startDepth = 14f, speed = 3f))
            battle.standAt(u)
            battle.runUntil(12f) { result != Result.PLAYING }
            assertEquals(80, battle.squad.count, "at u=$u")
        }
    }

    @Test
    fun `runners overtake walkers`() {
        val battle = Battle(quietLevel().copy(hordeSpeed = 1f))
        battle.horde.add(0.9f, 30f, ZombieKind.WALKER, 1e6f)
        battle.horde.add(-0.9f, 33f, ZombieKind.RUNNER, 1e6f)
        battle.run(6f)
        assertTrue(battle.horde.depth[2] < battle.horde.depth[1])
    }

    @Test
    fun `armoured zombies have four times the health`() {
        val plain = Battle(oneWave(squad = 1, zombies = 12, health = 3f, startDepth = 40f))
        val armoured = Battle(plain.spec.copy(armourShare = 1f))
        plain.step()
        armoured.step()
        assertEquals(3f, plain.horde.health[0])
        assertEquals(12f, armoured.horde.health[0])
        assertEquals(ZombieKind.ARMOURED, armoured.horde.kind[0])
    }

    @Test
    fun `each wave is tougher than the last`() {
        val battle = Battle(
            quietLevel().copy(waves = 2, columns = 4, zombieHealth = 2f, healthGrowth = 3f, startDepth = 30f, waveGap = 5),
        )
        battle.step()
        assertEquals(setOf(2f, 6f), (0 until battle.horde.size).map { battle.horde.health[it] }.toSet())
    }

    @Test
    fun `zombies over the limit wait off the bridge and none are lost`() {
        val battle = Battle(quietLevel().copy(waves = 1, rowsPerWave = 60, columns = 40, startDepth = 5f))
        battle.step()
        assertEquals(Horde.CAPACITY, battle.horde.size)
        assertEquals(2400, battle.horde.size + battle.horde.waiting)
    }
}
