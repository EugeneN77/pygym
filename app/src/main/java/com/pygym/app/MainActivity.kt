package com.pygym.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import com.pygym.app.data.Course
import com.pygym.app.data.CourseParser
import com.pygym.app.data.Progress
import com.pygym.app.data.Workspace
import com.pygym.app.python.PythonRunner
import com.pygym.app.ui.BlockScreen
import com.pygym.app.ui.IdeScreen
import com.pygym.app.ui.IdeState
import com.pygym.app.ui.LearnHome
import com.pygym.app.ui.LessonScreen
import com.pygym.app.ui.MeScreen
import com.pygym.app.ui.Navigator
import com.pygym.app.ui.ProjectScreen
import com.pygym.app.ui.ProjectsScreen
import com.pygym.app.ui.PyGymTheme
import com.pygym.app.ui.QuickQuizScreen
import com.pygym.app.ui.SearchScreen
import com.pygym.app.ui.UnitScreen
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

enum class Tab(val label: String, val icon: String) { LEARN("Learn", "📘"), CODE("Code", "▶"), PROJECTS("Projects", "🛠"), ME("Me", "📈") }

/**
 * Four tabs, each with its own back stack of routes ("home", "block:2", "unit:b1u03", "lesson:<id>",
 * "project:<id>", "search", "quiz"). Routes are strings so the stacks survive rotation and process death.
 */
class MainActivity : ComponentActivity(), Navigator {
    private val stacks = Tab.entries.associateWith { mutableStateListOf("home") }
    private var tab by mutableStateOf(Tab.LEARN)
    private var course by mutableStateOf<Course?>(null)
    private var loadError by mutableStateOf<String?>(null)
    private lateinit var progress: Progress
    private lateinit var ide: IdeState

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        savedInstanceState?.let { state ->
            state.getString(KEY_TAB)?.let { name -> Tab.entries.firstOrNull { it.name == name }?.let { tab = it } }
            Tab.entries.forEach { t ->
                state.getStringArrayList("$KEY_STACK.${t.name}")?.takeIf { it.isNotEmpty() }?.let { stacks.getValue(t).apply { clear(); addAll(it) } }
            }
        }
        progress = Progress(applicationContext)
        ide = IdeState(applicationContext, Workspace(File(filesDir, "workspace")))
        if (Build.FINGERPRINT != "robolectric") runCatching { PythonRunner.warmUp(applicationContext) }

        lifecycleScope.launch {
            try {
                val parsed = withContext(Dispatchers.Default) {
                    CourseParser.parse(assets.open("course.json").bufferedReader().use { it.readText() })
                }
                ide.registerChallenges(parsed)
                course = parsed
            } catch (e: Exception) {
                loadError = e.toString()
            }
        }

        setContent {
            PyGymTheme {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    val c = course
                    when {
                        c != null -> App(c)
                        loadError != null -> Centered("Couldn't load the course: $loadError")
                        else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    }
                }
            }
        }
    }

    @Composable
    private fun App(course: Course) {
        val stack = stacks.getValue(tab)
        BackHandler(enabled = stack.size > 1 || tab != Tab.LEARN) { back() }
        val keyboardOpen = WindowInsets.ime.getBottom(LocalDensity.current) > 0
        Scaffold(
            bottomBar = {
                if (!(keyboardOpen && tab == Tab.CODE)) {
                    NavigationBar {
                        Tab.entries.forEach { t ->
                            NavigationBarItem(
                                selected = t == tab,
                                onClick = { if (t == tab) stacks.getValue(t).let { s -> while (s.size > 1) s.removeAt(s.lastIndex) } else tab = t },
                                icon = { Text(t.icon, fontSize = 20.sp) },
                                label = { Text(t.label) },
                            )
                        }
                    }
                }
            },
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(bottom = padding.calculateBottomPadding())) {
                Route(course, stack.last())
            }
        }
    }

    @Composable
    private fun Route(course: Course, route: String) {
        val arg = route.substringAfter(':', "")
        when {
            tab == Tab.CODE -> IdeScreen(ide, progress)
            route.startsWith("block:") -> course.block(arg.toInt())?.let { BlockScreen(course, it, progress, this) } ?: Missing()
            route.startsWith("unit:") -> course.unit(arg)?.let { UnitScreen(course, it, progress, this) } ?: Missing()
            route.startsWith("lesson:") -> course.lesson(arg)?.let { LessonScreen(course, it, progress, this) } ?: Missing()
            route.startsWith("project:") -> course.project(arg)?.let { ProjectScreen(it, progress, this) } ?: Missing()
            route == "search" -> SearchScreen(course, progress, this)
            route == "quiz" -> QuickQuizScreen(course, progress, this)
            tab == Tab.PROJECTS -> ProjectsScreen(course, progress, this)
            tab == Tab.ME -> MeScreen(course, progress, this)
            else -> LearnHome(course, progress, this)
        }
    }

    @Composable
    private fun Missing() = Centered("This page no longer exists.")

    @Composable
    private fun Centered(text: String) = Box(Modifier.fillMaxSize().padding(androidx.compose.ui.unit.Dp(24f)), contentAlignment = Alignment.Center) { Text(text) }


    // ---- Navigator ----
    private fun push(route: String) { stacks.getValue(tab).add(route) }

    override fun back() {
        val stack = stacks.getValue(tab)
        when {
            stack.size > 1 -> stack.removeAt(stack.lastIndex)
            tab != Tab.LEARN -> tab = Tab.LEARN
            else -> finish()
        }
    }

    override fun openBlock(id: Int) = push("block:$id")
    override fun openUnit(id: String) = push("unit:$id")
    override fun openProject(id: String) = push("project:$id")
    override fun openSearch() = push("search")
    override fun openQuiz() = push("quiz")

    override fun openLesson(id: String) {
        progress.open(id)
        if (tab == Tab.CODE) tab = Tab.LEARN
        val stack = stacks.getValue(tab)
        // Prev/next replaces the lesson on top instead of stacking hundreds of entries.
        if (stack.last().startsWith("lesson:")) stack[stack.lastIndex] = "lesson:$id" else stack.add("lesson:$id")
    }

    override fun openUrl(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "No app found to open $url", Toast.LENGTH_LONG).show()
        }
    }

    override fun editInIde(exampleId: String, code: String) {
        ide.openExample(exampleId, code)
        tab = Tab.CODE
    }

    override fun openChallenge(id: String, starter: String) {
        ide.openChallenge(id, starter)
        tab = Tab.CODE
    }

    override fun onStop() {
        super.onStop()
        if (::ide.isInitialized) ide.save()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(KEY_TAB, tab.name)
        Tab.entries.forEach { t -> outState.putStringArrayList("$KEY_STACK.${t.name}", ArrayList(stacks.getValue(t))) }
    }

    companion object {
        private const val KEY_TAB = "tab"
        private const val KEY_STACK = "stack"
    }
}
