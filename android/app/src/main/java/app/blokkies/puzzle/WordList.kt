package app.blokkies.puzzle

import java.text.Normalizer

data class Entry(val word: String, val clue: String)

private val marks = Regex("\\p{M}+")
private val nonLetters = Regex("[^A-Z]")

/** Strips accents (ê -> E) and keeps only A-Z, so answers fit the A-Z keyboard. */
fun normalizeWord(raw: String): String =
    Normalizer.normalize(raw, Normalizer.Form.NFD).replace(marks, "").uppercase().replace(nonLetters, "")

/** Parses `WORD<TAB>clue` lines, skipping blanks, `#` comments, short words and duplicates. */
fun parseWordList(tsv: String): List<Entry> {
    val seen = HashSet<String>()
    val out = ArrayList<Entry>()
    for (line in tsv.lineSequence()) {
        if (line.isBlank() || line.startsWith("#")) continue
        val tab = line.indexOf('\t')
        if (tab < 0) continue
        val word = normalizeWord(line.substring(0, tab))
        val clue = line.substring(tab + 1).trim()
        if (word.length < 3 || clue.isEmpty() || !seen.add(word)) continue
        out += Entry(word, clue)
    }
    return out
}
