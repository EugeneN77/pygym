package bridgehold

import bridgehold.rules.Levels

/** Which levels are open, the best stars for each, and the settings. */
class Progress {
    var unlocked = 1
        private set
    private val best = IntArray(Levels.all.size)
    var sound = true
    var vibration = true

    val totalStars: Int get() = best.sum()

    fun stars(level: Int): Int = best[level - 1]

    fun won(level: Int, stars: Int) {
        best[level - 1] = maxOf(best[level - 1], stars)
        unlocked = maxOf(unlocked, minOf(level + 1, best.size))
    }

    fun save(): String = """
        version=1
        unlocked=$unlocked
        stars=${best.joinToString(",")}
        sound=$sound
        vibration=$vibration
    """.trimIndent()

    companion object {
        /** Reads whatever it can and uses defaults for the rest, so damaged data never stops the game. */
        fun load(text: String?): Progress {
            val values = text.orEmpty().lines().associate { it.substringBefore('=').trim() to it.substringAfter('=', "").trim() }
            return Progress().apply {
                unlocked = (values["unlocked"]?.toIntOrNull() ?: 1).coerceIn(1, best.size)
                values["stars"].orEmpty().split(',').take(best.size).forEachIndexed { i, stars ->
                    best[i] = (stars.toIntOrNull() ?: 0).coerceIn(0, 3)
                }
                sound = values["sound"] != "false"
                vibration = values["vibration"] != "false"
            }
        }
    }
}
