package com.pygym.app.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.time.LocalDate

/** Learner progress, persisted in SharedPreferences and observable by Compose. */
class Progress(context: Context) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)

    var completed by mutableStateOf(prefs.stringSet(KEY_COMPLETED))
        private set
    var solved by mutableStateOf(prefs.stringSet(KEY_SOLVED))
        private set
    var stepsDone by mutableStateOf(prefs.stringSet(KEY_STEPS))
        private set
    var quizScores by mutableStateOf(loadScores())
        private set
    var lastLessonId by mutableStateOf(prefs.getString(KEY_LAST, null))
        private set
    var activeDays by mutableStateOf(prefs.stringSet(KEY_DAYS))
        private set
    var codeRuns by mutableStateOf(prefs.getInt(KEY_RUNS, 0))
        private set

    fun isDone(lessonId: String) = lessonId in completed
    fun isSolved(id: String) = id in solved
    fun isStepDone(stepId: String) = stepId in stepsDone

    fun setDone(lessonId: String, done: Boolean) {
        completed = if (done) completed + lessonId else completed - lessonId
        prefs.edit().putStringSet(KEY_COMPLETED, completed).apply()
        if (done) markActiveToday()
    }

    fun setStepDone(stepId: String, done: Boolean) {
        stepsDone = if (done) stepsDone + stepId else stepsDone - stepId
        prefs.edit().putStringSet(KEY_STEPS, stepsDone).apply()
        if (done) markActiveToday()
    }

    /** A challenge ("Try it") whose output matched the expected output. */
    fun markSolved(id: String) {
        if (id in solved) return
        solved = solved + id
        prefs.edit().putStringSet(KEY_SOLVED, solved).apply()
        markActiveToday()
    }

    fun open(lessonId: String) {
        lastLessonId = lessonId
        prefs.edit().putString(KEY_LAST, lessonId).apply()
        markActiveToday()
    }

    fun countRun() {
        codeRuns += 1
        prefs.edit().putInt(KEY_RUNS, codeRuns).apply()
        markActiveToday()
    }

    /** Stores the best quiz score for a lesson. */
    fun recordQuiz(lessonId: String, correct: Int) {
        if (correct > (quizScores[lessonId] ?: -1)) {
            quizScores = quizScores + (lessonId to correct)
            prefs.edit().putString(KEY_SCORES, quizScores.entries.joinToString(",") { "${it.key}=${it.value}" }).apply()
        }
        markActiveToday()
    }

    /** Consecutive days (ending today or yesterday) on which the app was used to study. */
    fun streak(today: LocalDate = LocalDate.now()): Int = computeStreak(activeDays, today)

    fun reset() {
        prefs.edit().clear().apply()
        completed = emptySet(); solved = emptySet(); stepsDone = emptySet()
        quizScores = emptyMap(); lastLessonId = null; activeDays = emptySet(); codeRuns = 0
    }

    private fun markActiveToday() {
        val today = LocalDate.now().toString()
        if (today !in activeDays) {
            activeDays = activeDays + today
            prefs.edit().putStringSet(KEY_DAYS, activeDays).apply()
        }
    }

    private fun loadScores(): Map<String, Int> =
        prefs.getString(KEY_SCORES, "")!!.split(",").filter { "=" in it }.associate {
            val (k, v) = it.split("=", limit = 2); k to (v.toIntOrNull() ?: 0)
        }

    private fun android.content.SharedPreferences.stringSet(key: String): Set<String> =
        getStringSet(key, emptySet())!!.toSet()

    companion object {
        private const val KEY_COMPLETED = "completed"
        private const val KEY_SOLVED = "solved"
        private const val KEY_STEPS = "steps"
        private const val KEY_SCORES = "scores"
        private const val KEY_LAST = "last"
        private const val KEY_DAYS = "days"
        private const val KEY_RUNS = "runs"

        fun computeStreak(days: Set<String>, today: LocalDate): Int {
            var day = if (today.toString() in days) today else today.minusDays(1)
            var count = 0
            while (day.toString() in days) { count++; day = day.minusDays(1) }
            return count
        }
    }
}
