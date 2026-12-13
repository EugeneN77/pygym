package dev.pygym

import org.json.JSONObject
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Plain JVM tests (org.json comes from the test classpath). */
class ModelsTest {
    private val course = Course.parse(File("src/main/assets/course.json").readText())

    @Test
    fun courseShapeAndXp() {
        assertEquals(8, course.topics.size)
        assertEquals(24, course.lessons.size)
        assertEquals(690, course.totalXp)
        assertEquals(30, course.lesson("helper")!!.xp)
        assertTrue(course.lessons.drop(2).all { it.checks.size == 1 })
        assertTrue(course.lessons.take(2).all { it.checks.isEmpty() })
    }

    @Test
    fun payloadUsesLessonInputAndChecks() {
        val helper = course.lesson("helper")!!
        val p = JSONObject(Draft("a", "b", "ignored", debug = true).payload(helper))
        assertEquals("3", p.getString("input"))
        assertEquals("3000", p.getString("expected"))
        assertEquals("12000", p.getJSONArray("checks").getJSONObject(0).getString("expected"))
        assertEquals("b", p.getJSONObject("files").getString("utils.py"))
        val project = JSONObject(Draft("a", "b", "x\ny").payload(null))
        assertEquals("x\ny", project.getString("input"))
        assertTrue(project.isNull("expected"))
    }

    @Test
    fun gradingTrimsOnlyTrailingLineFeeds() {
        val hello = course.lesson("hello")!!
        fun report(out: String) = Report.parse(JSONObject().put("status", "ok").put("report",
            JSONObject().put("output", out).put("error", JSONObject.NULL).put("failedCheck", JSONObject.NULL)).toString())
        assertTrue(report("Hello, World!\n\n").passed(hello))
        assertFalse(report("Hello, World! \n").passed(hello))
        assertFalse(report("hello, world!\n").passed(hello))
        assertFalse(Report.parse("""{"status":"timeout"}""").passed(hello))
    }

    @Test
    fun parsesFailedCheckAndSteps() {
        val raw = """{"status":"ok","report":{"output":"3000\n","error":null,"variables":{"km":"3"},
            "steps":[{"file":"utils.py","line":2,"scope":"to_meters","after":false,"variables":{"km":"3"}}],
            "truncated":false,"failedCheck":{"input":"12","expected":"12000","output":"3000\n","error":null},
            "checksPassed":0,"checksTotal":1}}"""
        val r = Report.parse(raw)
        assertEquals(Step("utils.py", 2, "to_meters", false, mapOf("km" to "3")), r.steps.single())
        assertEquals(FailedCheck("12", "12000", "3000\n", null), r.failedCheck)
        assertFalse(r.passed(course.lesson("helper")))
        assertEquals(raw, r.json)
    }

    @Test
    fun firstDifferenceFindsLineAndColumn() {
        assertNull(firstDifference("a\nb", "a\nb\n"))
        assertEquals(Difference(1, 6, "Hello, World!", "Hello World"), firstDifference("Hello, World!", "Hello World\n"))
        assertEquals(Difference(3, 1, "1", ""), firstDifference("3\n2\n1", "3\n2\n"))
    }

    @Test
    fun explainsCommonErrors() {
        val colon = Problem("SyntaxError", "expected ':'", "main.py", 2, 9, "")
        assertTrue(explain(colon, false).startsWith("Add a colon"))
        assertTrue(explain(colon, true).startsWith("Añade dos puntos"))
        assertTrue(explain(Problem("KeyError", "'red'", "main.py", 3, null, ""), false).contains(".get("))
    }

    @Test
    fun progressStreaksLevelsAndBadges() {
        val mon = LocalDate.of(2026, 12, 7)
        val wins = listOf(Win("helper", mon), Win("helper", mon.plusDays(1)))
        val p = Progress.of(course, wins, mon.plusDays(1))
        assertEquals(30, p.xp)
        assertEquals(1, p.level)
        assertEquals(1, p.today)
        assertEquals(2, p.streak)
        assertEquals(setOf(Badge.FirstSteps), p.badges)
        // A missed day breaks the current streak but not the best one.
        assertEquals(0, Progress.of(course, wins, mon.plusDays(3)).streak)
        assertEquals(2, Progress.of(course, wins, mon.plusDays(3)).best)
        // Yesterday still counts while today has no win.
        assertEquals(2, Progress.of(course, wins, mon.plusDays(2)).streak)

        val all = course.lessons.mapIndexed { i, l -> Win(l.id, mon.plusDays((i % 3).toLong())) }
        val full = Progress.of(course, all, mon.plusDays(2))
        assertEquals(690, full.xp)
        assertEquals(7, full.level)
        assertEquals(Badge.entries.toSet(), full.badges)
        // Unknown lesson IDs (removed from the catalog) are ignored.
        assertEquals(0, Progress.of(course, listOf(Win("gone", mon)), mon).xp)
    }
}
