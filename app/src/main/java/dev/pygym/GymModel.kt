package dev.pygym

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate

sealed interface Screen {
    data object Welcome : Screen
    data object Learn : Screen
    data class Lessons(val topicId: String) : Screen
    data object Playground : Screen
    data object Progress : Screen
    data object Settings : Screen
    data object Editor : Screen
}

/** The lesson or project open in the editor. Survives activity recreation with the ViewModel. */
class Session(
    val id: String,
    val lesson: Lesson?,
    val projectName: String?,
    main: String,
    utils: String,
    input: String,
    report: Report?,
    changed: Boolean,
) {
    var main by mutableStateOf(TextFieldValue(main))
    var utils by mutableStateOf(TextFieldValue(utils))
    var input by mutableStateOf(input)
    var report by mutableStateOf(report)
    var stale by mutableStateOf(changed || report == null)
    var running by mutableStateOf(false)
    var debugging by mutableStateOf(false)
    var file by mutableIntStateOf(0)
    var split by mutableStateOf(false)
    var step by mutableIntStateOf(0)
    var tab by mutableStateOf(FeedbackTab.Output)

    val isLesson get() = lesson != null
    fun draft(debug: Boolean = false) = Draft(main.text, utils.text, input, debug)
    val passed get() = report?.passed(lesson) == true && !stale
}

enum class FeedbackTab { Output, Variables, Steps, Input }

class GymModel(app: Application) : AndroidViewModel(app) {
    private val store = GymStore(app, storeName)
    private var engine: Engine? = null

    var loaded by mutableStateOf(false); private set
    var course by mutableStateOf(Course(emptyList())); private set
    var config by mutableStateOf(Config()); private set
    var projects by mutableStateOf(emptyList<Project>()); private set
    var wins by mutableStateOf(emptyList<Win>()); private set
    var screen by mutableStateOf<Screen>(Screen.Learn); private set
    var session by mutableStateOf<Session?>(null); private set
    var progress by mutableStateOf(Progress()); private set

    private var returnTo: Screen = Screen.Learn
    private var runJob: Job? = null
    private var autoJob: Job? = null
    private var saveJob: Job? = null

    /** One-off messages for a snackbar, e.g. "+30 XP". */
    private val events = Channel<String>(Channel.BUFFERED)
    val messages = events.receiveAsFlow()

    init {
        viewModelScope.launch {
            val loadedCourse = withContext(Dispatchers.IO) {
                app.assets.open("course.json").bufferedReader().use { Course.parse(it.readText()) }
            }
            course = loadedCourse
            config = store.config()
            projects = store.projects()
            wins = store.wins()
            refreshProgress()
            screen = if (config.onboarded) Screen.Learn else Screen.Welcome
            loaded = true
        }
    }

    val es get() = config.spanish

    private fun refreshProgress() {
        progress = Progress.of(course, wins, today())
    }

    // ------------------------------------------------------------------ navigation

    fun go(target: Screen) {
        if (screen == Screen.Editor && target != Screen.Editor) leaveEditor()
        screen = target
    }

    /** Returns false when the system should handle Back (leave the app). */
    fun back(): Boolean = when (val s = screen) {
        Screen.Editor -> { go(returnTo); true }
        is Screen.Lessons -> { go(Screen.Learn); true }
        Screen.Playground, Screen.Progress, Screen.Settings -> { go(Screen.Learn); true }
        else -> false
    }

    // ------------------------------------------------------------------ preferences

    fun updateConfig(change: (Config) -> Config) {
        config = change(config)
        val snapshot = config
        viewModelScope.launch { store.saveConfig(snapshot) }
    }

    fun finishOnboarding() {
        updateConfig { it.copy(onboarded = true) }
        screen = Screen.Learn
    }

    /** Last unfinished lesson, else the first unsolved lesson in course order. */
    fun resumeLesson(): Lesson? {
        val last = course.lesson(config.lastLesson)
        if (last != null && last.id !in progress.solved) return last
        return course.lessons.firstOrNull { it.id !in progress.solved } ?: course.lessons.firstOrNull()
    }

    fun shareText(): String {
        val p = progress
        return if (es) "PyGym: nivel ${p.level}, ${p.xp} XP, ${p.solved.size}/${course.lessons.size} ejercicios, racha de ${p.streak} días."
        else "PyGym: level ${p.level}, ${p.xp} XP, ${p.solved.size}/${course.lessons.size} exercises solved, ${p.streak}-day streak."
    }

    // ------------------------------------------------------------------ editor sessions

    private fun engine(): Engine = engine ?: engineFactory(getApplication()).also { engine = it }

    fun openLesson(lesson: Lesson, runNow: Boolean = false) {
        if (screen != Screen.Editor) returnTo = screen
        if (screen == Screen.Editor) leaveEditor()
        updateConfig { it.copy(lastLesson = lesson.id) }
        engine().warm()
        viewModelScope.launch {
            val saved = store.draft(lesson.id)
            val s = Session(
                lesson.id, lesson, null,
                saved?.main ?: lesson.main, saved?.utils ?: lesson.utils, lesson.input,
                saved?.lastRun?.let { Report.parse(it) }, saved?.changed ?: false,
            )
            session = s
            screen = Screen.Editor
            if (runNow) run(false)
        }
    }

    fun openProject(project: Project) {
        returnTo = Screen.Playground
        engine().warm()
        viewModelScope.launch {
            val saved = store.draft(project.id)
            session = Session(
                project.id, null, project.name,
                saved?.main ?: "", saved?.utils ?: "", saved?.input ?: "",
                saved?.lastRun?.let { Report.parse(it) }, saved?.changed ?: false,
            ).apply { tab = FeedbackTab.Input.takeIf { report == null } ?: FeedbackTab.Output }
            screen = Screen.Editor
        }
    }

    fun editMain(value: TextFieldValue) = edit(value, utils = false)
    fun editUtils(value: TextFieldValue) = edit(value, utils = true)

    private fun edit(value: TextFieldValue, utils: Boolean) {
        val s = session ?: return
        val old = if (utils) s.utils else s.main
        if (value.text.length > MAX_SOURCE) return
        if (utils) s.utils = value else s.main = value
        if (old.text != value.text) changed(s)
    }

    /** Inserts text from the symbol bar at the cursor of the active file. */
    fun typeText(text: String) {
        val s = session ?: return
        if (s.file == 1) editUtils(insert(s.utils, text)) else editMain(insert(s.main, text))
    }

    fun editInput(value: String) {
        val s = session ?: return
        if (s.isLesson || value.length > MAX_INPUT || value == s.input) return
        s.input = value
        changed(s)
    }

    /** An edit makes the last result stale, cancels any run and schedules a save and, optionally, a run. */
    private fun changed(s: Session) {
        if (s.running) stopRun(s)
        s.stale = true
        saveJob?.cancel()
        saveJob = viewModelScope.launch {
            delay(SAVE_DELAY_MS)
            persistEdits(s)
        }
        autoJob?.cancel()
        if (config.auto) autoJob = viewModelScope.launch {
            delay(AUTO_RUN_DELAY_MS)
            run(false)
        }
    }

    private suspend fun persistEdits(s: Session) {
        val d = s.draft()
        store.saveEdits(s.id, d.main, d.utils, d.input)
    }

    fun run(debug: Boolean) {
        val s = session ?: return
        autoJob?.cancel()
        runJob?.cancel()
        s.running = true
        s.debugging = debug
        val draft = s.draft(debug)
        val payload = draft.payload(s.lesson)
        val engine = engine()
        val before = progress.solved
        val job = viewModelScope.launch {
            val raw = try {
                engine.run(payload)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Report.crash(e.message ?: e.javaClass.simpleName).json
            }
            val report = withContext(Dispatchers.Default) { Report.parse(raw) }
            ensureActive()
            if (session !== s) return@launch
            s.report = report
            s.stale = false
            s.running = false
            s.step = 0
            s.tab = when {
                debug && report.steps.isNotEmpty() -> FeedbackTab.Steps
                s.tab == FeedbackTab.Input -> FeedbackTab.Input
                else -> FeedbackTab.Output
            }
            val won = s.lesson?.takeIf { report.passed(it) }
            saveJob?.cancel()
            withContext(NonCancellable) {
                store.finishRun(SavedDraft(s.id, draft.main, draft.utils, draft.input, report.json, false), won?.id, today())
                if (won != null) {
                    wins = store.wins()
                    refreshProgress()
                    if (won.id !in before) events.trySend(if (es) "¡Resuelto! +${won.xp} XP" else "Solved! +${won.xp} XP")
                }
            }
        }
        job.invokeOnCompletion { if (it != null && session === s && runJob === job) s.running = false }
        runJob = job
    }

    fun stop() {
        val s = session ?: return
        stopRun(s)
        s.report = Report(RunStatus.Stopped)
    }

    private fun stopRun(s: Session) {
        runJob?.cancel()
        runJob = null
        engine?.stop()
        s.running = false
    }

    /** Restores both starter files. Earned credit is kept. */
    fun resetLesson() {
        val s = session ?: return
        val lesson = s.lesson ?: return
        stopRun(s)
        s.main = TextFieldValue(lesson.main, TextRange(0))
        s.utils = TextFieldValue(lesson.utils, TextRange(0))
        s.report = null
        s.stale = true
        autoJob?.cancel()
        saveJob?.cancel()
        viewModelScope.launch { store.deleteDraft(s.id) }
    }

    /** Moves the cursor to a reported error location. */
    fun jumpTo(file: String?, line: Int?) {
        val s = session ?: return
        if (line == null) return
        val utils = file == "utils.py"
        val v = if (utils) s.utils else s.main
        val offset = lineOffset(v.text, line)
        if (utils) { s.utils = v.copy(selection = TextRange(offset)); s.file = 1 } else { s.main = v.copy(selection = TextRange(offset)); s.file = 0 }
    }

    fun nextLesson() {
        val lesson = session?.lesson ?: return
        course.next(lesson)?.let { openLesson(it) } ?: go(Screen.Progress)
    }

    /** Queues pending edits when the learner leaves the editor or the activity stops. */
    fun flush() {
        val s = session ?: return
        if (saveJob?.isActive == true) {
            saveJob?.cancel()
            viewModelScope.launch(NonCancellable) { persistEdits(s) }
        }
    }

    private fun leaveEditor() {
        val s = session ?: return
        flush()
        autoJob?.cancel()
        if (s.running) stopRun(s)
        session = null
    }

    // ------------------------------------------------------------------ projects

    fun createProject(name: String) {
        viewModelScope.launch {
            val p = store.createProject(name, STARTER_PROJECT, "World")
            projects = store.projects()
            openProject(p)
        }
    }

    fun deleteProject(project: Project) {
        viewModelScope.launch {
            store.deleteProject(project.id)
            projects = store.projects()
        }
    }

    override fun onCleared() {
        engine?.close()
        store.shutdown()
    }

    companion object {
        const val SAVE_DELAY_MS = 250L
        const val AUTO_RUN_DELAY_MS = 750L
        const val MAX_SOURCE = 50_000
        const val MAX_INPUT = 4_096
        const val STARTER_PROJECT = "name = input()\nprint(f\"Hello, {name}!\")\n"

        /** Replaced in tests with a predictable runner. */
        var engineFactory: (Context) -> Engine = { PythonEngine(it) }
        var storeName: String? = "gym.db"
        var today: () -> LocalDate = { LocalDate.now() }

        fun lineOffset(text: String, line: Int): Int {
            var offset = 0
            repeat(line - 1) {
                val next = text.indexOf('\n', offset)
                if (next < 0) return text.length
                offset = next + 1
            }
            return offset
        }
    }

    private fun today() = Companion.today()
}
