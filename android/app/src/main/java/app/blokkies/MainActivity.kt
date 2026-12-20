package app.blokkies

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import app.blokkies.data.Settings
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.ui.Strings
import app.blokkies.ui.home.HomeScreen
import app.blokkies.ui.home.LanguageScreen
import app.blokkies.ui.home.PuzzleSource
import app.blokkies.ui.home.SettingsScreen
import app.blokkies.ui.home.StylePickScreen
import app.blokkies.ui.home.homeState
import app.blokkies.ui.play.PlayScreen
import app.blokkies.ui.play.PlayViewModel
import app.blokkies.ui.theme.BlokkiesTheme
import app.blokkies.ui.theme.LocalChrome
import kotlinx.coroutines.launch
import java.time.Clock
import kotlin.random.Random

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val graph = AppGraph.get(this)
        // One-time download of Google's handwriting model; the built-in reader works meanwhile.
        graph.recogniser.startModelDownload()
        setContent { BlokkiesTheme { App(graph) } }
    }
}

/** Picks the screen: Language and Style on first run, then Home, Play or Settings. */
@Composable
private fun App(graph: AppGraph) {
    val loaded by graph.settings.settings.collectAsState(initial = null)
    val settings = loaded ?: return Box(Modifier.fillMaxSize().background(LocalChrome.current.desk))
    val scope = rememberCoroutineScope()
    val update: ((Settings) -> Settings) -> Unit = { f -> scope.launch { graph.settings.update(f) } }
    val source = remember { PuzzleSource { graph.puzzle(it) } }
    val progressOf: (String) -> app.blokkies.data.Progress? = { graph.progress.load(it) }
    val clock = Clock.systemDefaultZone()
    var screen by rememberSaveable { mutableStateOf("home") }

    val lang = settings.lang ?: return LanguageScreen { l -> update { it.copy(lang = l) } }
    val s = Strings.of(lang)
    val style = settings.style
        ?: return StylePickScreen(s, lang, settings.difficulty, clock, source, progressOf) { st -> update { it.copy(style = st) } }

    when {
        screen == "settings" -> {
            BackHandler { screen = "home" }
            val ready by graph.recogniser.ready.collectAsState()
            SettingsScreen(settings, s, clock, source, ready, update, onBack = { screen = "home" }, progressOf = progressOf)
        }
        screen.startsWith("play:") -> {
            val spec = PuzzleSpec.fromKey(screen.removePrefix("play:"))
            val vm = viewModel(key = spec.key) { PlayViewModel(spec, graph::puzzle, graph.progress, graph.recent, graph.recogniser) }
            PlayScreen(
                vm, settings, Strings.of(spec.lang), update,
                onBack = { screen = "home" },
                onNextPuzzle = { screen = "play:" + PuzzleSpec(lang, style, settings.difficulty, number = Random.nextInt(1, 100_000)).key },
            )
        }
        else -> {
            // Recomputed on every resume, so a new day shows a new daily puzzle.
            var resumes by remember { mutableIntStateOf(0) }
            LifecycleResumeEffect(Unit) {
                resumes++
                onPauseOrDispose { }
            }
            val ui = remember(settings, resumes) { homeState(settings, clock, graph.recent.list(), progressOf) }
            HomeScreen(ui, s, clock, source, progressOf, onPlay = { screen = "play:" + it.key }, onSettings = { screen = "settings" })
        }
    }
}
