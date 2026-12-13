package com.pygym.app

import androidx.test.core.app.ApplicationProvider
import android.content.Context
import com.pygym.app.data.Course
import com.pygym.app.data.Level
import com.pygym.app.data.ProgressStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class CourseTest {
    private val ctx: Context = ApplicationProvider.getApplicationContext()
    private val course = Course.parse(ctx.assets.open("lessons.json").bufferedReader().readText())

    @Test
    fun courseHas150LessonsInTenModules() {
        assertEquals(10, course.modules.size)
        assertEquals(150, course.lessons.size)
        assertEquals((1..150).toList(), course.lessons.map { it.id })
        course.modules.forEach { assertEquals(15, it.lessons.size) }
    }

    @Test
    fun everyLessonIsComplete() {
        course.lessons.forEach { l ->
            assertTrue(l.title, l.body.length > 200)
            assertTrue(l.title, l.examples.isNotEmpty())
            assertTrue(l.title, l.quiz.size >= 3)
            l.quiz.forEach { q -> assertTrue(l.title, q.answer in q.options.indices) }
        }
    }

    @Test
    fun levelsProgressFromBeginnerToAdvanced() {
        assertEquals(Level.BEGINNER, course.lessons.first().level)
        assertEquals(Level.ADVANCED, course.lessons.last().level)
        val order = course.lessons.map { it.level.ordinal }
        assertEquals(order.sorted(), order)
    }

    @Test
    fun navigationHelpers() {
        assertEquals(2, course.next(1)?.id)
        assertEquals(null, course.next(150))
        assertEquals(null, course.previous(1))
    }

    @Test
    fun progressIsRecordedAndPersisted() {
        val store = ProgressStore(ctx)
        store.reset()
        assertEquals(30 + 50, store.recordQuiz(1, correct = 3, total = 3))  // first pass bonus
        assertEquals(30, store.recordQuiz(1, correct = 3, total = 3))       // no bonus twice
        assertEquals(10, store.recordQuiz(2, correct = 1, total = 3))       // 33% -> not passed
        store.toggleBookmark(5)

        val reloaded = ProgressStore(ctx).state.value
        assertTrue(reloaded.isDone(1))
        assertFalse(reloaded.isDone(2))
        assertEquals(33, reloaded.bestScores[2])
        assertEquals(120, reloaded.xp)
        assertEquals(setOf(5), reloaded.bookmarks)
        assertEquals(1, reloaded.currentStreak)
        assertEquals(77, reloaded.accuracy)
    }
}
