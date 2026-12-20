package app.blokkies.puzzle

import java.time.Clock
import java.time.LocalDate

/** Identifies one puzzle: today's daily (by [date]) or an endless one (by [number]). */
data class PuzzleSpec(
    val lang: Lang,
    val style: Style,
    val difficulty: Difficulty,
    val date: LocalDate? = null,
    val number: Int? = null,
) {
    init {
        require((date == null) != (number == null)) { "Give a date or a number" }
    }

    val key: String
        get() = "${lang.code}:${style.code}:${difficulty.code}:" + if (date != null) "d:$date" else "n:$number"

    val seed: Int get() = fnv1a(key)

    val isDaily: Boolean get() = date != null

    companion object {
        /** Today's puzzle in local time: a new day starts at local midnight. */
        fun daily(lang: Lang, style: Style, difficulty: Difficulty, clock: Clock): PuzzleSpec =
            PuzzleSpec(lang, style, difficulty, date = LocalDate.now(clock))

        fun fromKey(key: String): PuzzleSpec {
            val p = key.split(':')
            require(p.size == 5) { "Bad key $key" }
            val lang = Lang.entries.first { it.code == p[0] }
            val style = Style.entries.first { it.code == p[1] }
            val diff = Difficulty.entries.first { it.code == p[2] }
            return when (p[3]) {
                "d" -> PuzzleSpec(lang, style, diff, date = LocalDate.parse(p[4]))
                "n" -> PuzzleSpec(lang, style, diff, number = p[4].toInt())
                else -> throw IllegalArgumentException("Bad key $key")
            }
        }
    }
}
