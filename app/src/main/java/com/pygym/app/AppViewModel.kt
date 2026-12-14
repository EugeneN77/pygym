package com.pygym.app

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.pygym.app.data.Curriculum
import com.pygym.app.data.CurriculumLoader
import com.pygym.app.data.Day
import com.pygym.app.data.Progress
import com.pygym.app.data.ProgressStore
import com.pygym.app.data.RunResult
import com.pygym.app.python.PythonRunner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class Tab { Home, Plan, Playground, About }

sealed interface Screen {
    data class Main(val tab: Tab) : Screen
    data class Lesson(val day: Int, val startTab: Int = 0) : Screen
}

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val store = ProgressStore(app)

    var curriculum by mutableStateOf<Curriculum?>(null)
        private set
    var loadError by mutableStateOf<String?>(null)
        private set
    var progress by mutableStateOf(store.load())
        private set

    /** Simple back stack; the last element is the visible screen. */
    val backStack = mutableStateListOf<Screen>(Screen.Main(Tab.Home))
    val current: Screen get() = backStack.last()

    // Playground state survives tab switches.
    var playgroundCode by mutableStateOf(store.loadCode(PLAYGROUND) ?: DEFAULT_PLAYGROUND)
    var playgroundStdin by mutableStateOf("Ada")
    var playgroundResult by mutableStateOf<RunResult?>(null)
    var running by mutableStateOf(false)
        private set

    init {
        viewModelScope.launch {
            try {
                curriculum = withContext(Dispatchers.IO) { CurriculumLoader.load(app) }
            } catch (e: Exception) {
                loadError = e.message ?: e.toString()
            }
        }
        viewModelScope.launch { runCatching { PythonRunner.warmUp(app) } }
    }

    // ---- navigation ----
    fun selectTab(tab: Tab) {
        backStack.clear()
        backStack.add(Screen.Main(tab))
    }

    fun openLesson(day: Int, startTab: Int = 0) {
        backStack.add(Screen.Lesson(day, startTab))
    }

    fun back(): Boolean {
        if (backStack.size > 1) {
            backStack.removeAt(backStack.lastIndex)
            return true
        }
        val top = backStack.last()
        if (top is Screen.Main && top.tab != Tab.Home) {
            selectTab(Tab.Home)
            return true
        }
        return false
    }

    fun tryInPlayground(code: String, stdin: String = "") {
        playgroundCode = code
        playgroundStdin = stdin
        playgroundResult = null
        store.saveCode(PLAYGROUND, code)
        backStack.add(Screen.Main(Tab.Playground))
    }

    // ---- code execution ----
    fun runPlayground() {
        if (running) return
        store.saveCode(PLAYGROUND, playgroundCode)
        running = true
        viewModelScope.launch {
            playgroundResult = PythonRunner.run(getApplication(), playgroundCode, playgroundStdin)
            running = false
            touch()
        }
    }

    fun runTask(day: Day, code: String, stdin: String, onResult: (RunResult) -> Unit) {
        if (running) return
        saveDraft(day.day, code)
        running = true
        viewModelScope.launch {
            val result = PythonRunner.run(getApplication(), code, stdin, day.task.check)
            running = false
            if (result.passed == true) {
                progress = progress.copy(taskPassed = progress.taskPassed + day.day)
                maybeComplete(day)
            }
            touch()
            onResult(result)
        }
    }

    fun loadDraft(day: Int): String? = store.loadCode("day$day")
    fun saveDraft(day: Int, code: String) = store.saveCode("day$day", code)

    // ---- progress ----
    fun answerQuiz(day: Day, question: Int, option: Int) {
        val current = progress.quizAnswers[day.day] ?: List(day.quiz.size) { -1 }
        if (current.getOrNull(question) != -1) return // locked once answered
        val updated = current.toMutableList().also { it[question] = option }
        progress = progress.copy(quizAnswers = progress.quizAnswers + (day.day to updated))
        maybeComplete(day)
        touch()
    }

    fun retakeQuiz(day: Day) {
        progress = progress.copy(quizAnswers = progress.quizAnswers + (day.day to List(day.quiz.size) { -1 }))
        store.save(progress)
    }

    fun setComplete(day: Int, done: Boolean) {
        progress = progress.copy(completed = if (done) progress.completed + day else progress.completed - day)
        touch()
    }

    /** A day completes automatically once the quiz is finished and the exercise passes. */
    private fun maybeComplete(day: Day) {
        val answers = progress.quizAnswers[day.day]
        val quizDone = answers != null && answers.none { it < 0 }
        if (quizDone && day.day in progress.taskPassed) {
            progress = progress.copy(completed = progress.completed + day.day)
        }
    }

    private fun touch() {
        progress = store.touchStreak(progress)
        store.save(progress)
    }

    fun streak(): Int = store.currentStreak(progress)

    fun resetProgress() {
        store.reset()
        progress = Progress()
        playgroundCode = DEFAULT_PLAYGROUND
        playgroundStdin = "Ada"
        playgroundResult = null
    }

    companion object {
        private const val PLAYGROUND = "playground"
        val DEFAULT_PLAYGROUND = """
            # Welcome to the Playground!
            # Write any Python here and press Run.
            # input() reads lines from the Input box below.

            name = input("Your name: ")
            skills = ["python", "prompts", "RAG"]
            for i, skill in enumerate(skills, start=1):
                print(f"{i}. {name} will learn {skill}")
        """.trimIndent()
    }
}
