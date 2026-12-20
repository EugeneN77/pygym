package app.blokkies.puzzle

import java.io.File

/** Word lists straight from the app's assets (unit tests run in the module directory). */
object TestWords {
    private val cache = mutableMapOf<String, List<Entry>>()
    fun of(lang: String): List<Entry> =
        cache.getOrPut(lang) { parseWordList(File("src/main/assets/words/$lang.tsv").readText()) }
}
