package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class ShootingTest {
    /** Runs until the first volley has just been fired. */
    private fun Battle.firstVolley() = runUntil(2f) { bullets.size > 0 }

    /** Runs until the oldest bullet is past [depth]. */
    private fun Battle.untilBulletsPass(depth: Float) =
        runUntil(3f) { (0 until bullets.size).any { bullets.depth[it] > depth + 1f } }

    @Test
    fun `volley damage equals number of soldiers`() {
        val battle = Battle(quietLevel(squad = 37))
        battle.firstVolley()
        assertEquals(37.0, battle.bullets.totalDamage(), 0.01)
    }

    @Test
    fun `lit gate multiplies and gates stack`() {
        val battle = Battle(quietLevel(squad = 10, gates = listOf(5, 20)))
        battle.firstVolley()
        battle.untilBulletsPass(26f)
        val past = (0 until battle.bullets.size).filter { battle.bullets.depth[it] > 26f }
        assertEquals(1000.0, past.sumOf { battle.bullets.damage[it].toDouble() }, 1.0)
        assertTrue(past.size > 10, "the volley should fan out, got ${past.size} bullets")
    }

    @Test
    fun `grey gate does not multiply`() {
        val battle = Battle(quietLevel(squad = 10, gates = listOf(5)))
        // Off to one side, so no bullet hits it.
        battle.horde.add(-0.95f, 10f, ZombieKind.WALKER, 1e9f)
        battle.step()
        assertFalse(battle.gates[0].lit)
        battle.firstVolley()
        battle.untilBulletsPass(14f)
        val past = (0 until battle.bullets.size).filter { battle.bullets.depth[it] > 14f }
        assertEquals(10.0, past.sumOf { battle.bullets.damage[it].toDouble() }, 0.01)
    }

    @Test
    fun `gate lights when the last enemy in front of it dies`() {
        val battle = Battle(quietLevel(squad = 50, gates = listOf(5)))
        battle.horde.add(0f, 10f, ZombieKind.WALKER, 1f)
        battle.step()
        assertFalse(battle.gates[0].lit)
        battle.runUntil(3f) { gates[0].lit }
        assertEquals(1, battle.eventsOf(EventKind.GATE_LIT))
    }

    @Test
    fun `gate goes grey when the horde pushes back past it`() {
        val battle = Battle(quietLevel(gates = listOf(5)).copy(hordeSpeed = 3f, startDepth = 16f))
        battle.step()
        assertTrue(battle.gates[0].lit)
        battle.runUntil(3f) { !gates[0].lit }
        assertEquals(1, battle.eventsOf(EventKind.GATE_DARK))
    }

    @Test
    fun `visible bullets stay capped but damage is kept`() {
        val battle = Battle(quietLevel(squad = 5000, gates = listOf(5, 20, 100)))
        battle.firstVolley()
        battle.untilBulletsPass(44f)
        val past = (0 until battle.bullets.size).filter { battle.bullets.depth[it] > 44f }
        assertTrue(past.size <= 64, "got ${past.size}")
        assertEquals(5000.0 * 10_000, past.sumOf { battle.bullets.damage[it].toDouble() }, 5000.0 * 10)
        battle.run(20f)
        assertTrue(battle.bullets.size <= Bullets.CAPACITY)
    }

    @Test
    fun `squad across two lanes splits its fire`() {
        val battle = Battle(quietLevel(squad = 64))
        battle.standAt(-1f)
        battle.firstVolley()
        val left = battle.bullets.totalDamage { it < -1f }
        val middle = battle.bullets.totalDamage { it > -1f }
        assertTrue(left > 0 && middle > 0, "left $left middle $middle")
        assertEquals(64.0, left + middle, 0.01)
    }

    @Test
    fun `a bullet kills several weak zombies but not the whole horde`() {
        val battle = Battle(quietLevel(squad = 1000))
        repeat(40) { battle.horde.add(0f, 10f + it * 0.5f, ZombieKind.WALKER, 1f) }
        val before = battle.horde.size
        battle.firstVolley()
        battle.run(0.4f)
        val killed = before - battle.horde.size
        assertTrue(killed in 2..30, "killed $killed")
    }

    @Test
    fun `squad slides to the finger at a limited speed`() {
        val battle = Battle(quietLevel())
        battle.targetU = 1.4f
        battle.step()
        assertEquals(9f / 60f, Bridge.worldX(battle.squad.u, 0f), 0.001f)
        battle.run(1f)
        assertEquals(1.4f, battle.squad.u, 0.001f)
    }

    @Test
    fun `squad cannot leave the bridge`() {
        val battle = Battle(quietLevel())
        battle.targetU = 99f
        battle.run(3f)
        assertTrue(battle.squad.u < Bridge.OUTER_EDGE)
    }
}
