package app.blokkies.puzzle

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.text.Normalizer

/** The shipped word lists are big enough and clean enough to make good puzzles. */
class WordAssetsTest {
    private fun plain(s: String) =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").uppercase()

    private fun rawLines(lang: String) = File("src/main/assets/words/$lang.tsv").readLines()
        .filter { it.isNotBlank() && !it.startsWith("#") }

    @Test fun listsAreComplete() {
        for (lang in listOf("en", "af")) {
            val entries = parseWordList(File("src/main/assets/words/$lang.tsv").readText())
            assertTrue("$lang: ${entries.size} entries", entries.size >= 1900)
            for (line in rawLines(lang)) {
                val parts = line.split('\t')
                assertTrue("$lang: bad line '$line'", parts.size == 2)
                val word = normalizeWord(parts[0])
                assertTrue("$lang: '$word' length", word.length in 3..15)
                val clue = parts[1].trim()
                assertTrue("$lang: clue '$clue' for $word", clue.length in 1..25)
                val clueWords = plain(clue).split(Regex("[^A-Z]+"))
                assertTrue("$lang: clue '$clue' gives away $word", word !in clueWords)
            }
            val byLen = entries.groupingBy { it.word.length.coerceAtMost(7) }.eachCount()
            for (n in 3..6) assertTrue("$lang: ${byLen[n] ?: 0} words of $n letters", (byLen[n] ?: 0) >= 250)
            assertTrue("$lang: ${byLen[7] ?: 0} words of 7+ letters", (byLen[7] ?: 0) >= 400)
        }
    }
}
