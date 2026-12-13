package dev.pygym

import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import dev.pygym.Config as Prefs
import java.time.LocalDate

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class StoreTest {
    private val store = GymStore(ApplicationProvider.getApplicationContext(), "test.db")

    @After
    fun close() = store.shutdown()

    @Test
    fun runtimeAssetsArePackaged() {
        val packaged = ApplicationProvider.getApplicationContext<android.content.Context>().assets.list("runtime")!!.toSet()
        assertEquals(PythonEngine.ASSETS.keys, packaged)
    }

    @Test
    fun configRoundTrip() = runBlocking {
        assertEquals(Prefs(), store.config())
        val c = Prefs(onboarded = true, goal = 5, spanish = true, auto = false, theme = ThemeMode.Light, lastLesson = "helper")
        store.saveConfig(c)
        assertEquals(c, store.config())
    }

    @Test
    fun winsAreUniquePerLessonAndDay() = runBlocking {
        val day = LocalDate.of(2026, 12, 7)
        val d = SavedDraft("helper", "m", "u", "", "{}", false)
        store.finishRun(d, "helper", day)
        store.finishRun(d, "helper", day)
        store.finishRun(d, "helper", day.plusDays(1))
        store.finishRun(d, null, day.plusDays(2))
        assertEquals(listOf(Win("helper", day), Win("helper", day.plusDays(1))), store.wins())
        assertEquals(d, store.draft("helper"))
    }

    @Test
    fun editsKeepLastReportAndMarkChanged() = runBlocking {
        store.finishRun(SavedDraft("hello", "a", "", "", "{\"status\":\"ok\"}", false), null, LocalDate.now())
        store.saveEdits("hello", "b", "u", "")
        assertEquals(SavedDraft("hello", "b", "u", "", "{\"status\":\"ok\"}", true), store.draft("hello"))
        store.saveEdits("fresh", "x", "", "")
        assertEquals(SavedDraft("fresh", "x", "", "", null, true), store.draft("fresh"))
    }

    @Test
    fun projectsCreateAndDeleteWithDraft() = runBlocking {
        val p = store.createProject("  " + "n".repeat(60), "print(1)", "in")
        assertEquals(48, p.name.length)
        assertEquals(listOf(p), store.projects())
        assertEquals("in", store.draft(p.id)!!.input)
        store.deleteProject(p.id)
        assertEquals(emptyList<Project>(), store.projects())
        assertNull(store.draft(p.id))
    }
}
