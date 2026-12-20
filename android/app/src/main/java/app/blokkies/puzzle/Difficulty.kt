package app.blokkies.puzzle

enum class Lang(val code: String) { EN("en"), AF("af") }

/**
 * What each level changes: which words are used, how many letters start filled in,
 * whether wrong letters are marked as you type, and whether Reveal is offered.
 */
enum class Difficulty(
    val code: String,
    val maxLen: Int,
    val minLen: Int,
    val giveRatio: Double,
    val liveCheck: Boolean,
    val canReveal: Boolean,
) {
    EASY("easy", 6, 3, 0.25, liveCheck = true, canReveal = true),
    MEDIUM("medium", 99, 3, 0.08, liveCheck = false, canReveal = true),
    HARD("hard", 99, 4, 0.0, liveCheck = false, canReveal = true),
    EXPERT("expert", 99, 5, 0.0, liveCheck = false, canReveal = false);

    fun allows(word: String): Boolean = word.length in minLen..maxLen
}
