package com.pygym.app.data

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class AppViewModel(app: Application) : AndroidViewModel(app) {
    val store = ProgressStore(app)
    private val _course = MutableStateFlow<Course?>(null)
    val course: StateFlow<Course?> = _course

    init {
        viewModelScope.launch {
            _course.value = withContext(Dispatchers.IO) {
                val json = app.assets.open("lessons.json").bufferedReader().use { it.readText() }
                Course.parse(json)
            }
        }
    }
}
