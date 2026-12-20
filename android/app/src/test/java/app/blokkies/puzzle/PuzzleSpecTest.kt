package app.blokkies.puzzle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

class PuzzleSpecTest {
    private val day = LocalDate.of(2026, 12, 20)

    @Test
    fun keyFormat() {
        assertEquals("af:news:hard:d:2026-12-20", PuzzleSpec(Lang.AF, Style.NEWS, Difficulty.HARD, date = day).key)
        assertEquals("en:arrow:easy:n:42", PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.EASY, number = 42).key)
        assertEquals(fnv1a("en:arrow:easy:n:42"), PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.EASY, number = 42).seed)
    }

    @Test
    fun keysDifferPerSetting() {
        val base = PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.MEDIUM, date = day)
        val variants = listOf(base.copy(lang = Lang.AF), base.copy(style = Style.ARROW), base.copy(difficulty = Difficulty.EXPERT))
        for (v in variants) assertNotEquals(base.key, v.key)
    }

    @Test
    fun dailyFollowsLocalMidnight() {
        val zone = ZoneId.of("Africa/Johannesburg")
        val late = Clock.fixed(ZonedDateTime.of(2026, 12, 20, 23, 59, 0, 0, zone).toInstant(), zone)
        val early = Clock.fixed(ZonedDateTime.of(2026, 12, 21, 0, 1, 0, 0, zone).toInstant(), zone)
        assertEquals(day, PuzzleSpec.daily(Lang.EN, Style.NEWS, Difficulty.MEDIUM, late).date)
        assertEquals(day.plusDays(1), PuzzleSpec.daily(Lang.EN, Style.NEWS, Difficulty.MEDIUM, early).date)
    }

    @Test
    fun difficultyFilters() {
        for (seed in 1..10) {
            val easy = PuzzleFactory.make(PuzzleSpec(Lang.EN, Style.NEWS, Difficulty.EASY, number = seed), TestWords.of("en"))
            assertTrue(easy.words.all { it.length <= 6 })
            val expert = PuzzleFactory.make(PuzzleSpec(Lang.AF, Style.ARROW, Difficulty.EXPERT, number = seed), TestWords.of("af"))
            assertTrue(expert.words.all { it.length >= 5 })
            val hard = PuzzleFactory.make(PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.HARD, number = seed), TestWords.of("en"))
            assertTrue(hard.words.all { it.length >= 4 })
        }
    }

    @Test
    fun givenShare() {
        val expect = mapOf(
            Difficulty.EASY to 0.20..0.30, Difficulty.MEDIUM to 0.04..0.12,
            Difficulty.HARD to 0.0..0.0, Difficulty.EXPERT to 0.0..0.0,
        )
        for ((d, range) in expect) {
            var given = 0; var letters = 0
            for (seed in 1..20) {
                val p = PuzzleFactory.make(PuzzleSpec(Lang.EN, Style.NEWS, d, number = seed), TestWords.of("en"))
                for (i in 0 until p.size) if (p.isLetter(i)) { letters++; if (p.given[i]) given++ }
                for (i in 0 until p.size) if (p.given[i]) assertTrue(p.isLetter(i))
            }
            val share = given.toDouble() / letters
            assertTrue("$d share $share not in $range", share in range)
        }
    }

    @Test
    fun fromKeyRoundTrips() {
        val a = PuzzleSpec(Lang.AF, Style.NEWS, Difficulty.HARD, date = day)
        val b = PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.EXPERT, number = 99001)
        assertEquals(a, PuzzleSpec.fromKey(a.key))
        assertEquals(b, PuzzleSpec.fromKey(b.key))
    }

    @Test
    fun sameSpecSamePuzzle() {
        val s = PuzzleSpec(Lang.EN, Style.ARROW, Difficulty.MEDIUM, date = day)
        val a = PuzzleFactory.make(s, TestWords.of("en"))
        val b = PuzzleFactory.make(s, TestWords.of("en"))
        assertEquals(a.words, b.words)
        assertTrue(a.given.contentEquals(b.given))
    }
}
