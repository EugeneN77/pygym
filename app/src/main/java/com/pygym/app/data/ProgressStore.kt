package com.pygym.app.data

import android.content.Context
import java.time.LocalDate

data class Progress(
    val completed: Set<Int> = emptySet(),
    val taskPassed: Set<Int> = emptySet(),
    val quizAnswers: Map<Int, List<Int>> = emptyMap(),
    val streak: Int = 0,
    val lastActive: String = "",
) {
    fun isComplete(day: Int) = day in completed

    /** First day that isn't completed yet (or 90 when everything is done). */
    fun nextDay(): Int = (1..90).firstOrNull { it !in completed } ?: 90

    fun quizScore(day: Day): Pair<Int, Int>? {
        val answers = quizAnswers[day.day] ?: return null
        if (answers.any { it < 0 }) return null
        val correct = day.quiz.indices.count { answers.getOrNull(it) == day.quiz[it].answer }
        return correct to day.quiz.size
    }
}

/** Simple persistence in SharedPreferences: small data, no database needed. */
class ProgressStore(context: Context) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)

    fun load(): Progress {
        val completed = prefs.getStringSet(KEY_COMPLETED, emptySet())!!.mapNotNull { it.toIntOrNull() }.toSet()
        val passed = prefs.getStringSet(KEY_PASSED, emptySet())!!.mapNotNull { it.toIntOrNull() }.toSet()
        val quiz = prefs.all.keys.filter { it.startsWith(QUIZ_PREFIX) }.associate { key ->
            key.removePrefix(QUIZ_PREFIX).toInt() to
                prefs.getString(key, "")!!.split(",").mapNotNull { it.toIntOrNull() }
        }
        return Progress(
            completed = completed,
            taskPassed = passed,
            quizAnswers = quiz,
            streak = prefs.getInt(KEY_STREAK, 0),
            lastActive = prefs.getString(KEY_LAST_ACTIVE, "") ?: "",
        )
    }

    fun save(p: Progress) {
        prefs.edit().apply {
            putStringSet(KEY_COMPLETED, p.completed.map { it.toString() }.toSet())
            putStringSet(KEY_PASSED, p.taskPassed.map { it.toString() }.toSet())
            p.quizAnswers.forEach { (day, answers) -> putString(QUIZ_PREFIX + day, answers.joinToString(",")) }
            putInt(KEY_STREAK, p.streak)
            putString(KEY_LAST_ACTIVE, p.lastActive)
        }.apply()
    }

    /** Updates the daily streak: consecutive days with any learning activity. */
    fun touchStreak(p: Progress, today: LocalDate = LocalDate.now()): Progress {
        val todayStr = today.toString()
        if (p.lastActive == todayStr) return p
        val streak = if (p.lastActive == today.minusDays(1).toString()) p.streak + 1 else 1
        return p.copy(streak = streak, lastActive = todayStr)
    }

    fun currentStreak(p: Progress, today: LocalDate = LocalDate.now()): Int =
        if (p.lastActive == today.toString() || p.lastActive == today.minusDays(1).toString()) p.streak else 0

    fun loadCode(key: String): String? = prefs.getString(CODE_PREFIX + key, null)

    fun saveCode(key: String, code: String) {
        prefs.edit().putString(CODE_PREFIX + key, code).apply()
    }

    fun reset() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val KEY_COMPLETED = "completed"
        private const val KEY_PASSED = "task_passed"
        private const val KEY_STREAK = "streak"
        private const val KEY_LAST_ACTIVE = "last_active"
        private const val QUIZ_PREFIX = "quiz_"
        private const val CODE_PREFIX = "code_"
    }
}
