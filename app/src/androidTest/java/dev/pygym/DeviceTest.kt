package dev.pygym

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Exercises the real Android System WebView path: virtual-origin asset serving,
 * the Web Worker, Pyodide and runner.py. Run with ./gradlew :app:connectedDebugAndroidTest.
 */
@RunWith(AndroidJUnit4::class)
class DeviceTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val engine = PythonEngine(context)
    private val course = Course.parse(context.assets.open("course.json").bufferedReader().readText())

    @After
    fun close() = engine.close()

    @Test
    fun helperLessonTracesAcrossFilesAndChecksExtraInput() = runBlocking {
        val helper = course.lesson("helper")!!
        val solved = Report.parse(engine.run(Draft(helper.main, "def to_meters(km):\n    return km * 1000\n", "", debug = true).payload(helper)))
        assertTrue(solved.json, solved.passed(helper))
        assertTrue(solved.steps.any { it.file == "utils.py" && it.scope == "to_meters" && it.variables["km"] == "3" })

        val hardCoded = Report.parse(engine.run(Draft(helper.main, "def to_meters(km):\n    return 3000\n", "").payload(helper)))
        assertEquals("12000", hardCoded.failedCheck?.expected)
        assertEquals("3000\n", hardCoded.failedCheck?.output)
    }

    @Test
    fun syntaxErrorIsLocated() = runBlocking {
        val parity = course.lesson("parity")!!
        val r = Report.parse(engine.run(Draft(parity.main, parity.utils, "").payload(parity)))
        assertEquals(RunStatus.Ok, r.status)
        assertEquals("SyntaxError", r.problem?.type)
        assertEquals(2, r.problem?.line)
        assertNull(r.failedCheck)
    }
}
