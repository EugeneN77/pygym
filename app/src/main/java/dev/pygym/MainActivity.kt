package dev.pygym

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    private val model: GymModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { GymApp(model, ::share) }
    }

    override fun onStop() {
        model.flush()
        super.onStop()
    }

    private fun share(text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        startActivity(Intent.createChooser(send, null))
    }
}

private data class Dest(val screen: Screen, val icon: ImageVector, val en: String, val es: String)

private val DESTINATIONS = listOf(
    Dest(Screen.Learn, Icons.Default.Home, "Learn", "Aprender"),
    Dest(Screen.Playground, Icons.Default.Build, "Playground", "Zona libre"),
    Dest(Screen.Progress, Icons.Default.Star, "Progress", "Progreso"),
    Dest(Screen.Settings, Icons.Default.Settings, "Settings", "Ajustes"),
)

@Composable
fun GymApp(model: GymModel, onShare: (String) -> Unit) {
    GymTheme(model.config.theme, model.config.spanish) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            if (!model.loaded) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                return@Surface
            }
            val snackbar = remember { SnackbarHostState() }
            LaunchedEffect(model) { model.messages.collect { snackbar.showSnackbar(it) } }
            BackHandler(enabled = model.screen != Screen.Learn && model.screen != Screen.Welcome) { model.back() }

            val screen = model.screen
            val session = model.session
            val tabbed = screen != Screen.Welcome && screen != Screen.Editor
            val current = when (screen) {
                is Screen.Lessons -> Screen.Learn
                else -> screen
            }
            BoxWithConstraints(Modifier.fillMaxSize()) {
                val rail = maxWidth >= 600.dp
                Scaffold(
                    snackbarHost = { SnackbarHost(snackbar) },
                    bottomBar = {
                        if (tabbed && !rail) NavigationBar {
                            DESTINATIONS.forEach { d ->
                                NavigationBarItem(
                                    selected = current == d.screen, onClick = { model.go(d.screen) },
                                    icon = { Icon(d.icon, null) }, label = { Text(tr(d.en, d.es)) },
                                    modifier = Modifier.testTag("nav-${d.en}"),
                                )
                            }
                        }
                    },
                ) { padding ->
                    Row(Modifier.padding(padding).consumeWindowInsets(padding).fillMaxSize()) {
                        if (tabbed && rail) NavigationRail(Modifier.fillMaxHeight()) {
                            DESTINATIONS.forEach { d ->
                                NavigationRailItem(
                                    selected = current == d.screen, onClick = { model.go(d.screen) },
                                    icon = { Icon(d.icon, null) }, label = { Text(tr(d.en, d.es)) },
                                    modifier = Modifier.testTag("nav-${d.en}"),
                                )
                            }
                        }
                        Box(Modifier.weight(1f).fillMaxHeight()) {
                            when (screen) {
                                Screen.Welcome -> WelcomeScreen(model)
                                Screen.Learn -> LearnScreen(model)
                                is Screen.Lessons -> LessonsScreen(model, screen.topicId)
                                Screen.Playground -> PlaygroundScreen(model)
                                Screen.Progress -> ProgressScreen(model)
                                Screen.Settings -> SettingsScreen(model, onShare)
                                Screen.Editor -> if (session != null) EditorScreen(model, session)
                                else Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                            }
                        }
                    }
                }
            }
        }
    }
}
