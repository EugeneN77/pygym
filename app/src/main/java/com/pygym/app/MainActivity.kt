package com.pygym.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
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
import com.pygym.app.ui.HomeScreen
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
        enableEdgeToEdge()
        setContent { PyGymTheme { App() } }
    }
}

private val tabs = listOf(
    Triple("home", "Learn", Icons.Filled.Home),
    Triple("search", "Search", Icons.Filled.Search),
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
        route == "search" -> "Search"
        route == "playground" -> "Python Playground"
        route == "progress" -> "Your progress"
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
            HomeScreen(course, progress, onModule = { nav.navigate("module/$it") }, onLesson = ::openLesson)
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
