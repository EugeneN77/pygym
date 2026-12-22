package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class SideLanesTest {
    private val left = -SideLanes.CENTRE
    private val right = SideLanes.CENTRE

    @Test
    fun `plus card adds one soldier`() {
        val battle = Battle(quietLevel(cardRate = 2f))
        battle.standAt(left)
        battle.runUntil(5f) { eventsOf(EventKind.CARD_TAKEN) == 1 }
        assertEquals(2, battle.squad.count)
        battle.run(5f)
        assertEquals(12f, battle.squad.count.toFloat(), 1.1f, "about two a second")
    }

    @Test
    fun `cards are missed from the middle`() {
        val battle = Battle(quietLevel(cardRate = 3f))
        battle.run(10f)
        assertEquals(1, battle.squad.count)
    }

    @Test
    fun `shots up the left lane never hurt the horde`() {
        val battle = Battle(quietLevel(squad = 9))
        for (i in -9..9) battle.horde.add(i / 10f, 20f, ZombieKind.WALKER, 100f)
        battle.standAt(left)
        battle.run(5f)
        assertEquals(20, battle.horde.size)
        assertTrue((1 until battle.horde.size).all { battle.horde.health[it] == 100f })
    }

    @Test
    fun `shots up the right lane only hurt the ice`() {
        val battle = Battle(quietLevel(squad = 9, ice = listOf(1000)))
        for (i in -9..9) battle.horde.add(i / 10f, 20f, ZombieKind.WALKER, 100f)
        battle.standAt(right)
        battle.run(5f)
        assertTrue(battle.lanes.ice!!.shownHealth < 1000)
        assertTrue((1 until battle.horde.size).all { battle.horde.health[it] == 100f })
    }

    @Test
    fun `middle shots do not hurt the ice`() {
        val battle = Battle(quietLevel(squad = 9, ice = listOf(1000)))
        battle.run(3f)
        assertEquals(1000, battle.lanes.ice!!.shownHealth)
    }

    @Test
    fun `ice loses exactly the damage that hits it`() {
        val battle = Battle(quietLevel(squad = 7, ice = listOf(100)))
        battle.standAt(right)
        battle.runUntil(3f) { lanes.ice!!.shownHealth < 100 }
        battle.run(0.1f)
        assertEquals(93, battle.lanes.ice!!.shownHealth)
    }

    @Test
    fun `breaking ice frees the mech and the bonus cards`() {
        val battle = Battle(quietLevel(squad = 200, ice = listOf(150), bonusCards = 3))
        battle.standAt(right)
        battle.runUntil(5f) { eventsOf(EventKind.ICE_BROKEN) == 1 }
        assertNull(battle.lanes.ice)
        assertEquals(12f, battle.lanes.mechSeconds, 0.05f)
        assertEquals(3, battle.lanes.cards.count { it.kind == CardKind.BONUS })
        battle.run(12f)
        assertEquals(200 + 3 * 99, battle.squad.count)
        assertEquals(0f, battle.lanes.mechSeconds, 0.05f)
    }

    @Test
    fun `bonus cards are lost if the squad walks away`() {
        val battle = Battle(quietLevel(squad = 200, ice = listOf(150)))
        battle.standAt(right)
        battle.runUntil(5f) { lanes.ice == null }
        battle.standAt(0f)
        battle.run(12f)
        assertEquals(200, battle.squad.count)
        assertTrue(battle.lanes.cards.none { it.kind == CardKind.BONUS })
    }

    @Test
    fun `mech shoots the middle while the squad is on the right`() {
        val battle = Battle(quietLevel(squad = 200, ice = listOf(150)))
        for (i in -9..5) battle.horde.add(i / 10f, 30f, ZombieKind.WALKER, 5f)
        val before = battle.horde.size
        battle.standAt(right)
        battle.runUntil(5f) { lanes.ice == null }
        assertEquals(before, battle.horde.size)
        battle.run(3f)
        assertTrue(battle.horde.size < before)
    }

    @Test
    fun `minus card takes soldiers away`() {
        val battle = Battle(quietLevel(squad = 50, cardRate = 2f, minusEvery = 1))
        battle.standAt(left)
        battle.runUntil(5f) { eventsOf(EventKind.CARD_TAKEN) == 1 }
        assertEquals(40, battle.squad.count)
    }

    @Test
    fun `minus card never takes the squad below one`() {
        val battle = Battle(quietLevel(squad = 4, cardRate = 2f, minusEvery = 1))
        battle.standAt(left)
        battle.run(5f)
        assertEquals(1, battle.squad.count)
        assertEquals(Result.PLAYING, battle.result)
    }

    @Test
    fun `second ice block arrives after the first is broken and its cards have passed`() {
        val battle = Battle(quietLevel(squad = 200, ice = listOf(150, 5000)))
        battle.standAt(right)
        battle.runUntil(5f) { lanes.ice == null }
        battle.runUntil(15f) { lanes.ice != null }
        assertEquals(200 + 3 * 99, battle.squad.count, "all bonus cards were taken first")
        assertEquals(5000, battle.lanes.ice!!.fullHealth)
        battle.runUntil(15f) { lanes.ice!!.depth <= SideLanes.ICE_DEPTH }
        assertNotNull(battle.lanes.ice)
    }
}
