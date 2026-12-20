package com.hivesiege.game

import android.content.Context

/** Persists the best score on the device. */
class HighScoreStore(context: Context) {
    private val prefs = context.getSharedPreferences("hive_siege", Context.MODE_PRIVATE)

    fun load(): Int = prefs.getInt(KEY, 0)

    fun save(score: Int) {
        if (score > load()) prefs.edit().putInt(KEY, score).apply()
    }

    private companion object {
        const val KEY = "high_score"
    }
}
