package app.blokkies.data

import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Style

/** The player's choices. A null [lang] or [style] means first run hasn't finished yet. */
data class Settings(
    val lang: Lang? = null,
    val style: Style? = null,
    val difficulty: Difficulty = Difficulty.MEDIUM,
    val fingerWrites: Boolean = false,
    val keyboardShown: Boolean = true,
    /** The "pen found" hint has been shown. */
    val penSeen: Boolean = false,
)
