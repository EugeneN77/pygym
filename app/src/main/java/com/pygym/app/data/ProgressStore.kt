package com.pygym.app.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.time.LocalDate

data class Progress(
    val completed: Set<Int> = emptySet(),
    val bestScores: Map<Int, Int> = emptyMap(),
    val bookmarks: Set<Int> = emptySet(),
    val xp: Int = 0,
    val lastLessonId: Int? = null,
    val activeDays: Set<String> = emptySet(),
    val quizzesTaken: Int = 0,
    val questionsAnswered: Int = 0,
    val questionsCorrect: Int = 0,
) {
    fun isDone(id: Int) = id in completed

    val currentStreak: Int
        get() {
            var day = LocalDate.now()
            if (day.toString() !in activeDays) day = day.minusDays(1)
            var n = 0
            while (day.toString() in activeDays) { n++; day = day.minusDays(1) }
            return n
        }

    val longestStreak: Int
        get() {
            val days = activeDays.mapNotNull { runCatching { LocalDate.parse(it) }.getOrNull() }.sorted()
            var best = 0; var run = 0; var prev: LocalDate? = null
            for (d in days) {
                run = if (prev != null && prev.plusDays(1) == d) run + 1 else 1
                best = maxOf(best, run); prev = d
            }
            return best
        }

    val accuracy: Int
        get() = if (questionsAnswered == 0) 0 else questionsCorrect * 100 / questionsAnswered
}

/** Persists learner progress in SharedPreferences and exposes it as a StateFlow. */
class ProgressStore(context: Context) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(load())
    val state: StateFlow<Progress> = _state

    private fun load(): Progress = Progress(
        completed = prefs.ints("completed"),
        bestScores = prefs.getStringSet("scores", emptySet())!!.mapNotNull {
            val (k, v) = it.split(":").let { p -> p.getOrNull(0) to p.getOrNull(1) }
            val key = k?.toIntOrNull(); val value = v?.toIntOrNull()
            if (key != null && value != null) key to value else null
        }.toMap(),
        bookmarks = prefs.ints("bookmarks"),
        xp = prefs.getInt("xp", 0),
        lastLessonId = prefs.getInt("last", -1).takeIf { it >= 0 },
        activeDays = prefs.getStringSet("days", emptySet())!!.toSet(),
        quizzesTaken = prefs.getInt("quizzes", 0),
        questionsAnswered = prefs.getInt("answered", 0),
        questionsCorrect = prefs.getInt("correct", 0),
    )

    private fun save(p: Progress) {
        prefs.edit()
            .putStringSet("completed", p.completed.map(Int::toString).toSet())
            .putStringSet("scores", p.bestScores.map { "${it.key}:${it.value}" }.toSet())
            .putStringSet("bookmarks", p.bookmarks.map(Int::toString).toSet())
            .putInt("xp", p.xp)
            .putInt("last", p.lastLessonId ?: -1)
            .putStringSet("days", p.activeDays)
            .putInt("quizzes", p.quizzesTaken)
            .putInt("answered", p.questionsAnswered)
            .putInt("correct", p.questionsCorrect)
            .apply()
        _state.value = p
    }

    private fun update(f: (Progress) -> Progress) = save(f(_state.value))

    private fun Progress.touch() = copy(activeDays = activeDays + LocalDate.now().toString())

    fun openLesson(id: Int) = update { it.copy(lastLessonId = id).touch() }

    fun toggleBookmark(id: Int) = update {
        it.copy(bookmarks = if (id in it.bookmarks) it.bookmarks - id else it.bookmarks + id)
    }

    /** Records a finished quiz. Returns XP earned. A lesson counts as complete at >= 60%. */
    fun recordQuiz(lessonId: Int, correct: Int, total: Int): Int {
        val pct = if (total == 0) 100 else correct * 100 / total
        val passed = pct >= PASS_PERCENT
        var earned = 0
        update { p ->
            val firstPass = passed && lessonId !in p.completed
            earned = correct * 10 + if (firstPass) 50 else 0
            p.copy(
                completed = if (passed) p.completed + lessonId else p.completed,
                bestScores = p.bestScores + (lessonId to maxOf(pct, p.bestScores[lessonId] ?: 0)),
                xp = p.xp + earned,
                quizzesTaken = p.quizzesTaken + 1,
                questionsAnswered = p.questionsAnswered + total,
                questionsCorrect = p.questionsCorrect + correct,
            ).touch()
        }
        return earned
    }

    fun markComplete(lessonId: Int) = update { it.copy(completed = it.completed + lessonId).touch() }

    fun reset() {
        prefs.edit().clear().apply()
        _state.value = Progress()
    }

    private fun android.content.SharedPreferences.ints(key: String) =
        getStringSet(key, emptySet())!!.mapNotNull { it.toIntOrNull() }.toSet()

    companion object {
        const val PASS_PERCENT = 60
    }
}
