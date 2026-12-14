package com.pygym.app.data

import android.app.Application
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class ThemeMode { SYSTEM, LIGHT, DARK }

class AppViewModel(app: Application) : AndroidViewModel(app) {
    val store = ProgressStore(app)
    private val _course = MutableStateFlow<Course?>(null)
    val course: StateFlow<Course?> = _course

    val runner = PythonRunner(app)
    private val prefs = app.getSharedPreferences("playground", android.content.Context.MODE_PRIVATE)
    private val _code = MutableStateFlow(prefs.getString("code", null) ?: WELCOME_CODE)
    val playgroundCode: StateFlow<String> = _code

    private val settings = app.getSharedPreferences("settings", android.content.Context.MODE_PRIVATE)
    private val _theme = MutableStateFlow(
        runCatching { ThemeMode.valueOf(settings.getString("theme", null) ?: "") }.getOrDefault(ThemeMode.SYSTEM)
    )
    val themeMode: StateFlow<ThemeMode> = _theme

    fun setThemeMode(mode: ThemeMode) {
        _theme.value = mode
        settings.edit { putString("theme", mode.name) }
    }

    fun setPlaygroundCode(code: String) {
        _code.value = code
        prefs.edit { putString("code", code) }
    }

    init {
        viewModelScope.launch {
            _course.value = withContext(Dispatchers.IO) {
                val json = app.assets.open("lessons.json").bufferedReader().use { it.readText() }
                Course.parse(json)
            }
        }
    }

    companion object {
        val WELCOME_CODE = """
            # Welcome to the PyGym playground!
            # Write any Python here and tap Run.

            name = "Pythonista"
            for i in range(3):
                print(f"Hello, {name}! #{i + 1}")

            squares = [n * n for n in range(1, 6)]
            print("Squares:", squares)
        """.trimIndent()
    }
}
