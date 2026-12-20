package app.blokkies

import android.content.Context
import app.blokkies.data.ProgressStore
import app.blokkies.data.RecentStore
import app.blokkies.data.SettingsRepository
import app.blokkies.ink.MlKitRecogniser
import app.blokkies.ink.PointCloudRecogniser
import app.blokkies.puzzle.Entry
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.parseWordList
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/** The app's single instances: settings, saved progress, handwriting and puzzle making. */
class AppGraph(context: Context) {
    private val app = context.applicationContext
    val settings = SettingsRepository(app)
    val progress = ProgressStore(File(app.filesDir, "progress"))
    val recent = RecentStore(File(app.filesDir, "recent.json"))
    val recogniser = MlKitRecogniser(PointCloudRecogniser())

    private val lists = ConcurrentHashMap<Lang, List<Entry>>()
    private val cache = object : LinkedHashMap<String, Puzzle>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Puzzle>?) = size > 8
    }

    fun words(lang: Lang): List<Entry> = lists.getOrPut(lang) {
        app.assets.open("words/${lang.code}.tsv").bufferedReader().use { parseWordList(it.readText()) }
    }

    /** The puzzle for [spec], made off the main thread and kept for the next few asks. */
    suspend fun puzzle(spec: PuzzleSpec): Puzzle = withContext(Dispatchers.Default) {
        synchronized(cache) { cache[spec.key] } ?: PuzzleFactory.make(spec, words(spec.lang)).also {
            synchronized(cache) { cache[spec.key] = it }
        }
    }

    companion object {
        @Volatile private var instance: AppGraph? = null
        fun get(context: Context): AppGraph =
            instance ?: synchronized(this) { instance ?: AppGraph(context).also { instance = it } }
    }
}
