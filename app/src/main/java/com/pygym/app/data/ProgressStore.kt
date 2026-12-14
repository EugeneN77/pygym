package com.pygym.app.data

import android.content.Context
import androidx.core.content.edit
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
    val solvedChallenges: Set<Int> = emptySet(),
    /** Questions answered wrong and not yet answered right since ("lessonId:index"). */
    val missed: Set<String> = emptySet(),
    val examScores: Map<Int, Int> = emptyMap(),
) {
    fun examPassed(moduleId: Int) = (examScores[moduleId] ?: 0) >= ProgressStore.EXAM_PASS_PERCENT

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

    private fun load(): Progress {
        val p = read()
        val version = prefs.getInt("schema", if (prefs.all.isEmpty()) SCHEMA else 1)
        return if (version < 2) migrateV1(p).also(::write) else p
    }

    private fun read(): Progress = Progress(
        completed = prefs.ints("completed"),
        bestScores = prefs.intMap("scores"),
        bookmarks = prefs.ints("bookmarks"),
        xp = prefs.getInt("xp", 0),
        lastLessonId = prefs.getInt("last", -1).takeIf { it >= 0 },
        activeDays = prefs.getStringSet("days", emptySet())!!.toSet(),
        quizzesTaken = prefs.getInt("quizzes", 0),
        questionsAnswered = prefs.getInt("answered", 0),
        questionsCorrect = prefs.getInt("correct", 0),
        solvedChallenges = prefs.ints("challenges"),
        missed = prefs.getStringSet("missed", emptySet())!!.toSet(),
        examScores = prefs.intMap("exams"),
    )

    private fun save(p: Progress) {
        write(p)
        _state.value = p
    }

    private fun write(p: Progress) {
        prefs.edit {
            putInt("schema", SCHEMA)
            putStringSet("completed", p.completed.map(Int::toString).toSet())
            putStringSet("scores", p.bestScores.map { "${it.key}:${it.value}" }.toSet())
            putStringSet("bookmarks", p.bookmarks.map(Int::toString).toSet())
            putInt("xp", p.xp)
            putInt("last", p.lastLessonId ?: -1)
            putStringSet("days", p.activeDays)
            putInt("quizzes", p.quizzesTaken)
            putInt("answered", p.questionsAnswered)
            putInt("correct", p.questionsCorrect)
            putStringSet("challenges", p.solvedChallenges.map(Int::toString).toSet())
            putStringSet("missed", p.missed)
            putStringSet("exams", p.examScores.map { "${it.key}:${it.value}" }.toSet())
        }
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

    /** Remembers wrong answers for the review queue; a right answer clears the question. */
    fun recordAnswer(key: String, right: Boolean) = update {
        it.copy(missed = if (right) it.missed - key else it.missed + key)
    }

    /** Records a review session or exam's answers in the overall stats. Returns XP earned. */
    fun recordPractice(correct: Int, total: Int): Int {
        val earned = correct * 5
        update { it.copy(xp = it.xp + earned, questionsAnswered = it.questionsAnswered + total,
            questionsCorrect = it.questionsCorrect + correct).touch() }
        return earned
    }

    /** Records a module exam. Returns XP earned (bonus the first time it is passed). */
    fun recordExam(moduleId: Int, correct: Int, total: Int): Int {
        val pct = if (total == 0) 100 else correct * 100 / total
        val firstPass = pct >= EXAM_PASS_PERCENT && !_state.value.examPassed(moduleId)
        val earned = recordPractice(correct, total) + if (firstPass) 200 else 0
        update { it.copy(xp = it.xp + if (firstPass) 200 else 0,
            examScores = it.examScores + (moduleId to maxOf(pct, it.examScores[moduleId] ?: 0))) }
        return earned
    }

    /** Marks a coding challenge solved. Returns XP earned (only the first time). */
    fun recordChallenge(id: Int): Int {
        if (id in _state.value.solvedChallenges) return 0
        update { it.copy(solvedChallenges = it.solvedChallenges + id, xp = it.xp + CHALLENGE_XP).touch() }
        return CHALLENGE_XP
    }

    fun markComplete(lessonId: Int) = update { it.copy(completed = it.completed + lessonId).touch() }

    fun reset() {
        prefs.edit { clear() }
        _state.value = Progress()
    }

    private fun android.content.SharedPreferences.ints(key: String) =
        getStringSet(key, emptySet())!!.mapNotNull { it.toIntOrNull() }.toSet()

    private fun android.content.SharedPreferences.intMap(key: String) =
        getStringSet(key, emptySet())!!.mapNotNull {
            val parts = it.split(":")
            val k = parts.getOrNull(0)?.toIntOrNull(); val v = parts.getOrNull(1)?.toIntOrNull()
            if (k != null && v != null) k to v else null
        }.toMap()

    companion object {
        /** Version of the stored id layout. 2 = security module moved from position 11 to 8. */
        const val SCHEMA = 2

        /** In schema 1 the security module was last (lessons 151-165, module 11, challenges 21-22). */
        fun migrateLessonV1(id: Int) = when (id) {
            in 106..150 -> id + 15
            in 151..165 -> id - 45
            else -> id
        }
        fun migrateModuleV1(id: Int) = when (id) {
            in 8..10 -> id + 1
            11 -> 8
            else -> id
        }
        fun migrateChallengeV1(id: Int) = when (id) {
            in 15..20 -> id + 2
            21, 22 -> id - 6
            else -> id
        }

        fun migrateV1(p: Progress) = p.copy(
            completed = p.completed.map(::migrateLessonV1).toSet(),
            bestScores = p.bestScores.mapKeys { migrateLessonV1(it.key) },
            bookmarks = p.bookmarks.map(::migrateLessonV1).toSet(),
            lastLessonId = p.lastLessonId?.let(::migrateLessonV1),
            solvedChallenges = p.solvedChallenges.map(::migrateChallengeV1).toSet(),
            missed = p.missed.mapNotNull { key ->
                val (lesson, index) = key.split(":").takeIf { it.size == 2 } ?: return@mapNotNull null
                lesson.toIntOrNull()?.let { "${migrateLessonV1(it)}:$index" }
            }.toSet(),
            examScores = p.examScores.mapKeys { migrateModuleV1(it.key) },
        )

        const val PASS_PERCENT = 60
        const val EXAM_PASS_PERCENT = 70
        const val EXAM_SIZE = 20
        const val CHALLENGE_XP = 100
    }
}
