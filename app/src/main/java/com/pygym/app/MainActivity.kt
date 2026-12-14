package com.pygym.app

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Terminal
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.pygym.app.ui.AboutScreen
import com.pygym.app.ui.HomeScreen
import com.pygym.app.ui.LessonScreen
import com.pygym.app.ui.PlanScreen
import com.pygym.app.ui.PlaygroundScreen
import com.pygym.app.ui.theme.PyGymTheme

class PyGymApp : Application()

class MainActivity : ComponentActivity() {
    private val vm: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            PyGymTheme { AppRoot(vm) }
        }
    }
}

@Composable
fun AppRoot(vm: AppViewModel) {
    val curriculum = vm.curriculum
    val screen = vm.current
    BackHandler(enabled = vm.backStack.size > 1 || (screen is Screen.Main && screen.tab != Tab.Home)) {
        vm.back()
    }
    Scaffold(
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = {
            if (screen is Screen.Main) {
                NavigationBar {
                    val items = listOf(
                        Triple(Tab.Home, "Home", Icons.Filled.Home),
                        Triple(Tab.Plan, "90-Day Plan", Icons.AutoMirrored.Filled.MenuBook),
                        Triple(Tab.Playground, "Playground", Icons.Filled.Terminal),
                        Triple(Tab.About, "About", Icons.Filled.Info),
                    )
                    items.forEach { (tab, label, icon) ->
                        NavigationBarItem(
                            selected = screen.tab == tab,
                            onClick = { vm.selectTab(tab) },
                            icon = { Icon(icon, contentDescription = label) },
                            label = { Text(label) },
                        )
                    }
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
            when {
                vm.loadError != null -> Text("Could not load lessons: ${vm.loadError}", Modifier.padding(24.dp))
                curriculum == null -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                else -> when (screen) {
                    is Screen.Main -> when (screen.tab) {
                        Tab.Home -> HomeScreen(vm, curriculum)
                        Tab.Plan -> PlanScreen(vm, curriculum)
                        Tab.Playground -> PlaygroundScreen(vm)
                        Tab.About -> AboutScreen(vm, curriculum)
                    }
                    is Screen.Lesson -> LessonScreen(vm, curriculum, screen.day, screen.startTab)
                }
            }
        }
    }
}
