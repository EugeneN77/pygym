package bridgehold.rules

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class LevelsTest {
    private val levels = Levels.all

    /** Checks that a feature is absent before [first] and present somewhere from then on. */
    private fun appearsFrom(first: Int, name: String, has: (LevelSpec) -> Boolean) {
        assertEquals(emptyList<Int>(), levels.filter { it.number < first && has(it) }.map { it.number }, "$name too early")
        assertTrue(has(levels[first - 1]), "$name missing at level $first")
    }

    @Test
    fun `there are 30 levels numbered 1 to 30`() {
        assertEquals((1..30).toList(), levels.map { it.number })
    }

    @Test
    fun `elements never appear before their level`() {
        appearsFrom(2, "x5") { 5 in it.gates }
        appearsFrom(3, "ice") { it.iceHealth.isNotEmpty() }
        appearsFrom(6, "x20") { 20 in it.gates }
        appearsFrom(8, "runners") { it.runnerShare > 0f }
        appearsFrom(11, "x100") { 100 in it.gates }
        appearsFrom(13, "minus cards") { it.minusEvery > 0 }
        appearsFrom(16, "armour") { it.armourShare > 0f }
        appearsFrom(21, "second ice") { it.iceHealth.size > 1 }
    }

    @Test
    fun `there is a boss exactly every fifth level`() {
        assertEquals((5..30 step 5).toList(), levels.filter { it.bossHealth > 0 }.map { it.number })
    }

    @Test
    fun `later waves are never weaker than earlier ones`() {
        val odd = levels.filter { it.waveHealth != it.waveHealth.sorted() }.map { it.number }
        assertEquals(emptyList<Int>(), odd)
    }

    @Test
    fun `first level of each new element has a hint`() {
        for (n in listOf(1, 2, 3, 5, 6, 8, 11, 13, 16, 21)) {
            assertTrue(levels[n - 1].hint.isNotBlank(), "level $n has no hint")
        }
    }

    @Test
    fun `bad number reports line and column`() {
        val good = Levels.source()
        val lines = good.lines().toMutableList()
        val columns = lines[0].split(',').map { it.trim() }
        val cells = lines[1].split(',').toMutableList()
        cells[columns.indexOf("cardRate")] = "fast"
        lines[1] = cells.joinToString(",")
        val error = assertThrows(IllegalArgumentException::class.java) { Levels.parse(lines.joinToString("\n")) }
        assertTrue("line 2" in error.message!! && "cardRate" in error.message!!, error.message)
    }

    @Test
    fun `missing column is named`() {
        val error = assertThrows(IllegalArgumentException::class.java) { Levels.parse("number\n1") }
        assertTrue("startSquad" in error.message!!, error.message)
    }
}
