package com.example.snake

import android.content.SharedPreferences

/** Loads and saves [Settings] in the app's preferences. */
class SettingsStore(private val prefs: SharedPreferences) {

    fun load() = Settings(
        speed = prefs.getInt(SPEED, 3).coerceIn(1, Settings.SPEED_LEVELS),
        edges = if (prefs.getBoolean(WRAP, false)) Edges.WRAP else Edges.WALLS,
        vibrate = prefs.getBoolean(VIBRATE, true),
        controls = ControlMode.fromPref(prefs.getString(CONTROLS, null)),
        sound = prefs.getBoolean(SOUND, true),
    )

    fun save(s: Settings) {
        prefs.edit()
            .putInt(SPEED, s.speed)
            .putBoolean(WRAP, s.edges == Edges.WRAP)
            .putBoolean(VIBRATE, s.vibrate)
            .putString(CONTROLS, s.controls.name)
            .putBoolean(SOUND, s.sound)
            .apply()
    }

    private companion object {
        const val SPEED = "speed"
        const val WRAP = "wrap"
        const val VIBRATE = "vibrate"
        const val CONTROLS = "controls"
        const val SOUND = "sound"
    }
}
