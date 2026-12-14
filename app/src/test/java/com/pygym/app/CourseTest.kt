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
    fun courseHas165LessonsInElevenModules() {
        assertEquals(11, course.modules.size)
        assertEquals(165, course.lessons.size)
        assertEquals((1..165).toList(), course.lessons.map { it.id })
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
        // The core path (modules 1-10) goes beginner -> advanced; module 11 is a security elective.
        val core = course.lessons.take(150)
        assertEquals(Level.ADVANCED, core.last().level)
        val order = core.map { it.level.ordinal }
        assertEquals(order.sorted(), order)
    }

    @Test
    fun navigationHelpers() {
        assertEquals(2, course.next(1)?.id)
        assertEquals(151, course.next(150)?.id)
        assertEquals(null, course.next(165))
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

