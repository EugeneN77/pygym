package com.pygym.app

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.pygym.app.data.ContentBlock
import com.pygym.app.data.CourseParser
import com.pygym.app.data.Progress
import com.pygym.app.data.Workspace
import com.pygym.app.python.PythonRunner
import com.pygym.app.ui.Highlighter
import com.pygym.app.ui.IdeState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.time.LocalDate

class CourseTest {
    private val course = CourseParser.parse(File("src/main/assets/course.json").readText())

    @Test fun hasAtLeast300Lessons() {
        assertEquals(3, course.blocks.size)
        assertEquals(30, course.blocks.sumOf { it.units.size })
        assertTrue("lessons: ${course.lessons.size}", course.lessons.size >= 300)
        assertTrue(course.projects.size >= 20)
    }

    @Test fun lessonsCoverAllNinetyDaysInOrder() {
        val days = course.lessons.map { it.day }
        assertEquals(days.sorted(), days)
        assertEquals((1..90).toSet(), days.toSet())
        course.blocks.forEach { b -> b.lessons.forEach { l -> assertTrue(l.id, l.day in b.days) } }
    }

    @Test fun idsAreUniqueAndResolvable() {
        assertEquals(course.lessons.size, course.lessons.map { it.id }.toSet().size)
        course.lessons.forEach { l -> assertEquals(l, course.lesson(l.id)) }
        course.projects.forEach { p -> assertTrue(p.id, course.unit(p.after) != null) }
    }

    @Test fun everyLessonHasContentAndValidQuiz() {
        for (l in course.lessons) {
            assertTrue(l.id, l.blocks.isNotEmpty())
            assertTrue("${l.id} quiz", l.quiz.size >= 2)
            l.quiz.forEach { q -> assertTrue(q.text, q.answer in q.options.indices && q.options.size >= 2) }
        }
    }

    @Test fun mostLessonsHaveRunnableCode() {
        val runnable = course.lessons.count { l -> l.blocks.any { it is ContentBlock.Code && it.runnable } }
        assertTrue("runnable lessons: $runnable", runnable >= course.lessons.size * 3 / 4)
    }

    @Test fun searchFindsLessons() {
        assertTrue(course.search("dictionary").isNotEmpty())
        assertTrue(course.search("embedding").isNotEmpty())
        assertTrue(course.search("zzqqxx").isEmpty())
    }

    @Test fun videoLinksUseTimestamps() {
        assertTrue(course.videoAt(90).endsWith("t=90s"))
    }

    @Test fun highlighterPreservesText() {
        for (l in course.lessons) for (b in l.blocks) if (b is ContentBlock.Code) {
            assertEquals(b.code, Highlighter.highlight(b.code).text)
        }
    }

    @Test fun streakCountsConsecutiveDays() {
        val today = LocalDate.of(2026, 12, 16)
        assertEquals(3, Progress.computeStreak(setOf("2026-12-16", "2026-12-15", "2026-12-14", "2026-12-12"), today))
        assertEquals(2, Progress.computeStreak(setOf("2026-12-15", "2026-12-14"), today))
        assertEquals(0, Progress.computeStreak(setOf("2026-12-13"), today))
    }

    @Test fun outputMatchingIgnoresTrailingWhitespace() {
        assertTrue(PythonRunner.outputMatches("Hello\n  \n", "Hello"))
        assertTrue(PythonRunner.outputMatches("a  \nb\n", "a\nb"))
        assertFalse(PythonRunner.outputMatches("a\nc", "a\nb"))
        assertFalse(PythonRunner.outputMatches("anything", ""))
    }

    @Test fun autoIndentAfterColon() {
        val old = TextFieldValue("if x:", TextRange(5))
        val new = IdeState.autoIndent(old, TextFieldValue("if x:\n", TextRange(6)))
        assertEquals("if x:\n    ", new.text)
        assertEquals(10, new.selection.start)
        val inner = TextFieldValue("def f():\n    return 1", TextRange(21))
        val after = IdeState.autoIndent(inner, TextFieldValue("def f():\n    return 1\n", TextRange(22)))
        assertEquals("def f():\n    return 1\n", after.text)
    }

    @Test fun workspaceSanitizesNamesAndBlocksEscapes() {
        assertEquals("hello.py", Workspace.sanitize("hello"))
        assertEquals("my_file.txt", Workspace.sanitize("my file.txt"))
        assertNull(Workspace.sanitize("   "))
        val ws = Workspace(Files.createTempDirectory("ws").toFile())
        assertTrue(ws.exists(Workspace.DEFAULT_FILE))
        val escaped = runCatching { ws.file("../outside.py") }
        assertTrue(escaped.isFailure)
    }
}
