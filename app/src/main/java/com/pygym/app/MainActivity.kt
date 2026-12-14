package com.pygym.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material.icons.filled.Settings
import androidx.compose.runtime.DisposableEffect
import com.pygym.app.data.ThemeMode
import com.pygym.app.ui.SettingsScreen
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.pygym.app.data.AppViewModel
import com.pygym.app.data.Course
import com.pygym.app.data.ProgressStore
import com.pygym.app.ui.ChallengeScreen
import com.pygym.app.ui.HomeScreen
import com.pygym.app.ui.PracticeScreen
import com.pygym.app.ui.QuizFlow
import com.pygym.app.ui.LessonScreen
import com.pygym.app.ui.ModuleScreen
import com.pygym.app.ui.PlaygroundScreen
import com.pygym.app.ui.ProgressScreen
import com.pygym.app.ui.PyGymTheme
import com.pygym.app.ui.QuizScreen
import com.pygym.app.ui.SearchScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            val vm: AppViewModel = viewModel()
            val mode by vm.themeMode.collectAsStateWithLifecycle()
            val dark = when (mode) {
                ThemeMode.SYSTEM -> isSystemInDarkTheme()
                ThemeMode.DARK -> true
                ThemeMode.LIGHT -> false
            }
            // Keep status/navigation bar icons readable when the app theme differs from the system's.
            DisposableEffect(dark) {
                val style = if (dark) SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                else SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
                onDispose {}
            }
            PyGymTheme(dark = dark) { App(vm) }
        }
    }
}

private val tabs = listOf(
    Triple("home", "Learn", Icons.Filled.Home),
    Triple("search", "Search", Icons.Filled.Search),
    Triple("practice", "Practice", Icons.Filled.CheckCircle),
    Triple("playground", "Code", Icons.Filled.Edit),
    Triple("progress", "Progress", Icons.Filled.Star),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun App(vm: AppViewModel = viewModel()) {
    val course by vm.course.collectAsStateWithLifecycle()
    val progress by vm.store.state.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route ?: "home"
    val isTab = tabs.any { it.first == route }
    val c = course

    val title = when {
        c == null -> "PyGym"
        route.startsWith("module") -> entry?.arguments?.getInt("id")?.let { c.module(it)?.title } ?: ""
        route.startsWith("lesson") -> entry?.arguments?.getInt("id")?.let { "Lesson $it" } ?: ""
        route.startsWith("quiz") -> "Quiz"
        route == "practice" -> "Practice"
        route == "review" -> "Review your mistakes"
        route.startsWith("exam") -> entry?.arguments?.getInt("id")?.let { "Module $it exam" } ?: "Exam"
        route.startsWith("challenge") -> "Coding challenge"
        route == "search" -> "Search"
        route == "playground" -> "Python Playground"
        route == "progress" -> "Your progress"
        route == "settings" -> "Settings"
        else -> "PyGym"
    }
    val lessonId = if (route.startsWith("lesson")) entry?.arguments?.getInt("id") else null

    Scaffold(
        topBar = {
            if (route != "home") {
                TopAppBar(
                    title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    navigationIcon = {
                        if (!isTab) IconButton(onClick = { nav.popBackStack() }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                    },
                    actions = {
                        if (isTab) IconButton(onClick = { nav.navigate("settings") }) {
                            Icon(Icons.Filled.Settings, contentDescription = "Settings")
                        }
                        if (lessonId != null) {
                            IconButton(onClick = { vm.store.toggleBookmark(lessonId) }) {
                                Text(if (lessonId in progress.bookmarks) "🔖" else "📑")
                            }
                        }
                    },
                )
            }
        },
        bottomBar = {
            if (isTab) NavigationBar {
                tabs.forEach { (r, label, icon) ->
                    NavigationBarItem(
                        selected = route == r,
                        onClick = {
                            nav.navigate(r) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label) },
                    )
                }
            }
        },
    ) { pad ->
        if (c == null) {
            Box(Modifier.fillMaxSize().padding(pad), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        } else {
            Graph(nav, c, vm, Modifier.padding(pad))
        }
    }
}

@Composable
private fun Graph(nav: NavHostController, course: Course, vm: AppViewModel, modifier: Modifier) {
    val progress by vm.store.state.collectAsStateWithLifecycle()
    val idArg = listOf(navArgument("id") { type = NavType.IntType })
    fun openLesson(id: Int) = nav.navigate("lesson/$id")

    NavHost(nav, startDestination = "home", modifier = modifier) {
        composable("home") {
            HomeScreen(course, progress, onModule = { nav.navigate("module/$it") }, onLesson = ::openLesson,
                onSettings = { nav.navigate("settings") })
        }
        composable("search") { SearchScreen(course, progress, onLesson = ::openLesson) }
        composable("playground") {
            val code by vm.playgroundCode.collectAsStateWithLifecycle()
            PlaygroundScreen(
                code = code,
                onCodeChange = vm::setPlaygroundCode,
                onRun = { src, stdin -> vm.runner.run(src, stdin) },
                onReset = { vm.setPlaygroundCode(AppViewModel.WELCOME_CODE) },
            )
        }
        composable("settings") {
            val mode by vm.themeMode.collectAsStateWithLifecycle()
            SettingsScreen(mode, systemDark = isSystemInDarkTheme(), onMode = vm::setThemeMode)
        }
        composable("practice") {
            PracticeScreen(
                course, progress,
                onReview = { nav.navigate("review") },
                onExam = { nav.navigate("exam/$it") },
                onChallenge = { nav.navigate("challenge/$it") },
            )
        }
        composable("review") {
            QuizFlow(
                key = "review",
                // Snapshot the queue when a session starts; answering right removes items for next time.
                items = { vm.store.state.value.missed.mapNotNull { course.items[it] }.shuffled().take(REVIEW_SIZE) },
                passPercent = 100,
                passTitle = "All mastered!",
                failText = "Questions you missed stay in your review queue. Try them again soon.",
                onAnswer = vm.store::recordAnswer,
                onFinish = vm.store::recordPractice,
                primaryAction = null,
                backLabel = "Back to practice",
                onBack = { nav.popBackStack() },
                showSource = { item -> course.lesson(item.lessonId)?.let { "From lesson ${it.id}: ${it.title}" }.orEmpty() },
            )
        }
        composable("exam/{id}", idArg) { e ->
            val moduleId = e.arguments!!.getInt("id")
            QuizFlow(
                key = "exam-$moduleId",
                items = { course.moduleItems(moduleId).shuffled().take(ProgressStore.EXAM_SIZE) },
                passPercent = ProgressStore.EXAM_PASS_PERCENT,
                passTitle = "Exam passed! 🏅",
                failText = "You need ${ProgressStore.EXAM_PASS_PERCENT}% to pass. Missed questions were added to your review queue.",
                onAnswer = vm.store::recordAnswer,
                onFinish = { correct, total -> vm.store.recordExam(moduleId, correct, total) },
                primaryAction = null,
                backLabel = "Back to practice",
                onBack = { nav.popBackStack() },
                showSource = { item -> "Lesson ${item.lessonId}" },
            )
        }
        composable("challenge/{id}", idArg) { e ->
            course.challenge(e.arguments!!.getInt("id"))?.let { ch ->
                val next = course.challenges.firstOrNull { it.id > ch.id }
                ChallengeScreen(
                    challenge = ch,
                    solved = ch.id in progress.solvedChallenges,
                    onGrade = { code -> vm.runner.grade(code, ch.testsJson, ch.testLabels) },
                    onSolved = { vm.store.recordChallenge(ch.id) },
                    onNext = next?.let { n -> { nav.navigate("challenge/${n.id}") { popUpTo("challenge/{id}") { inclusive = true } } } },
                )
            }
        }
        composable("progress") { ProgressScreen(course, progress, onLesson = ::openLesson, onReset = vm.store::reset) }
        composable("module/{id}", idArg) { e ->
            course.module(e.arguments!!.getInt("id"))?.let { ModuleScreen(it, progress, onLesson = ::openLesson) }
        }
        composable("lesson/{id}", idArg) { e ->
            course.lesson(e.arguments!!.getInt("id"))?.let { l ->
                LessonScreen(
                    lesson = l, course = course, progress = progress,
                    onOpened = { vm.store.openLesson(l.id) },
                    onQuiz = { nav.navigate("quiz/${l.id}") },
                    onLesson = { id -> nav.navigate("lesson/$id") { popUpTo("lesson/{id}") { inclusive = true } } },
                    onTryIt = { src ->
                        vm.setPlaygroundCode(src)
                        nav.navigate("playground") {
                            popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                            launchSingleTop = true
                        }
                    },
                )
            }
        }
        composable("quiz/{id}", idArg) { e ->
            course.lesson(e.arguments!!.getInt("id"))?.let { l ->
                val next = course.next(l.id)
                QuizScreen(
                    lesson = l,
                    onAnswer = vm.store::recordAnswer,
                    onFinish = { correct, total -> vm.store.recordQuiz(l.id, correct, total) },
                    onBackToLesson = { nav.popBackStack() },
                    onNextLesson = next?.let { n ->
                        {
                            nav.navigate("lesson/${n.id}") { popUpTo("lesson/{id}") { inclusive = true } }
                        }
                    },
                )
            }
        }
    }
}

private const val REVIEW_SIZE = 15
