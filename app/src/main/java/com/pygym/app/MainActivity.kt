package com.pygym.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxSize
import com.pygym.app.data.CurriculumParser
import com.pygym.app.data.Progress
import com.pygym.app.ui.BlockScreen
import com.pygym.app.ui.HomeScreen
import com.pygym.app.ui.LessonScreen
import com.pygym.app.ui.PyGymTheme
import com.pygym.app.ui.QuizMixScreen

/** Screens are encoded as strings ("home", "block:2", "lesson:b1-l3", "quiz") so the back stack survives rotation. */
class MainActivity : ComponentActivity() {
    private val backStack = mutableStateListOf("home")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        savedInstanceState?.getStringArrayList(KEY_STACK)?.let { backStack.clear(); backStack.addAll(it) }

        val curriculum = CurriculumParser.parse(assets.open("curriculum.json").bufferedReader().use { it.readText() })
        val progress = Progress(applicationContext)

        setContent {
            PyGymTheme {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    val current = backStack.last()
                    val back: () -> Unit = { if (backStack.size > 1) backStack.removeAt(backStack.lastIndex) }
                    BackHandler(enabled = backStack.size > 1, onBack = back)

                    val openLesson: (String) -> Unit = { id ->
                        progress.open(id)
                        // Replace a lesson on top of a lesson (prev/next) instead of stacking.
                        if (backStack.last().startsWith("lesson:")) backStack[backStack.lastIndex] = "lesson:$id"
                        else backStack.add("lesson:$id")
                    }
                    val openUrl: (String) -> Unit = { url -> openLink(url) }

                    when {
                        current.startsWith("block:") -> {
                            val block = curriculum.block(current.removePrefix("block:").toInt())!!
                            BlockScreen(curriculum, block, progress, back, openLesson, openUrl)
                        }
                        current.startsWith("lesson:") -> {
                            val lesson = curriculum.lesson(current.removePrefix("lesson:"))!!
                            LessonScreen(curriculum, lesson, progress, back, openLesson, openUrl)
                        }
                        current == "quiz" -> QuizMixScreen(curriculum, progress, back)
                        else -> HomeScreen(
                            curriculum, progress,
                            openBlock = { backStack.add("block:$it") },
                            openLesson = openLesson,
                            openQuizMix = { backStack.add("quiz") },
                            openUrl = openUrl,
                        )
                    }
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putStringArrayList(KEY_STACK, ArrayList(backStack))
    }

    private fun openLink(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, "No app found to open $url", Toast.LENGTH_LONG).show()
        }
    }

    companion object { private const val KEY_STACK = "backStack" }
}
