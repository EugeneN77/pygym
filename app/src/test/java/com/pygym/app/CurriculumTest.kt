package com.pygym.app

import com.pygym.app.data.CurriculumParser
import com.pygym.app.data.Progress
import com.pygym.app.ui.Highlighter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

class CurriculumTest {
    private val curriculum = CurriculumParser.parse(File("src/main/assets/curriculum.json").readText())

    @Test fun hasThreeBlocksCoveringNinetyDays() {
        assertEquals(3, curriculum.blocks.size)
        assertEquals(30, curriculum.lessons.size)
        var day = 1
        for (l in curriculum.lessons) {
            assertEquals("${l.id} start day", day, l.startDay)
            day = l.endDay + 1
        }
        assertEquals(91, day)
    }

    @Test fun everyLessonIsComplete() {
        for (l in curriculum.lessons) {
            assertTrue(l.id, l.sections.isNotEmpty() && l.examples.isNotEmpty() && l.quiz.size >= 3)
            l.quiz.forEach { q -> assertTrue(q.text, q.answer in q.options.indices) }
        }
    }

    @Test fun videoLinksStartAtBlockTimestamps() {
        assertEquals("https://youtu.be/XK7IjeTLam8?t=90", curriculum.videoAt(curriculum.blocks[0].videoStart))
    }

    @Test fun streakCountsConsecutiveDays() {
        val today = LocalDate.of(2026, 12, 16)
        val days = setOf("2026-12-16", "2026-12-15", "2026-12-14", "2026-12-12")
        assertEquals(3, Progress.computeStreak(days, today))
        assertEquals(2, Progress.computeStreak(setOf("2026-12-15", "2026-12-14"), today)) // yesterday still counts
        assertEquals(0, Progress.computeStreak(setOf("2026-12-13"), today))
    }

    @Test fun highlighterPreservesText() {
        for (l in curriculum.lessons) for (e in l.examples) {
            assertEquals(e.code, Highlighter.highlight(e.code).text)
        }
    }
}
