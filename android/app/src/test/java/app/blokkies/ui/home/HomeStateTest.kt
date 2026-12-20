package app.blokkies.ui.home

import app.blokkies.data.Progress
import app.blokkies.data.Settings
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Style
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class HomeStateTest {
    private val settings = Settings(Lang.EN, Style.NEWS, Difficulty.MEDIUM)
    private fun clock(utc: String) = Clock.fixed(Instant.parse(utc), ZoneId.of("Africa/Johannesburg"))

    @Test fun todayFollowsClock() {
        val before = homeState(settings, clock("2026-12-20T21:59:00Z"), emptyList()) { null } // 23:59 local
        val after = homeState(settings, clock("2026-12-20T22:01:00Z"), emptyList()) { null } // 00:01 local
        assertNotEquals(before.todaySpec.key, after.todaySpec.key)
        assertEquals(LocalDate.of(2026, 12, 21), after.todaySpec.date)
        assertEquals(Difficulty.MEDIUM, after.todaySpec.difficulty)
    }

    @Test fun continueFiltersBySettings() {
        val recent = listOf(
            "en:news:medium:n:5", "af:news:medium:n:6", "en:arrow:medium:n:7",
            "en:news:hard:n:8", "en:news:medium:n:9", "not a key",
        )
        val saved = mapOf(
            "en:news:medium:n:5" to Progress("", 10, true),
            "en:news:medium:n:9" to Progress("", 10, false, percent = 40),
        )
        val h = homeState(settings, clock("2026-12-20T10:00:00Z"), recent) { saved[it] }
        assertEquals(listOf(5, 9), h.continueList.map { it.spec.number })
        assertEquals(listOf(Status.Solved, Status.Started(40)), h.continueList.map { it.status })
        assertEquals(Status.NotStarted, h.todayStatus)
    }
}
