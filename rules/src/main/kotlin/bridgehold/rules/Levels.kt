package bridgehold.rules

/** Loads the levels from `levels.csv`, which can be edited in any spreadsheet. */
object Levels {
    val all: List<LevelSpec> by lazy { parse(source()) }

    fun source(): String =
        checkNotNull(Levels::class.java.getResourceAsStream("/levels.csv")) { "levels.csv is missing" }
            .bufferedReader().use { it.readText() }

    fun parse(csv: String): List<LevelSpec> {
        val lines = csv.lines()
        val columns = lines.first().split(',').map { it.trim() }
        return lines.withIndex().drop(1).filter { it.value.isNotBlank() }.map { (index, line) ->
            // The hint is the last column and may itself contain commas.
            Row(index + 1, columns, line.split(",", limit = columns.size)).toLevel()
        }
    }

    private class Row(val line: Int, val columns: List<String>, val cells: List<String>) {
        fun text(name: String): String {
            val at = columns.indexOf(name)
            require(at >= 0) { "levels.csv has no column named $name" }
            return requireNotNull(cells.getOrNull(at)) { "levels.csv line $line has no value for $name" }.trim()
        }

        private fun <T : Any> read(name: String, kind: String, text: String, convert: (String) -> T?): T =
            requireNotNull(convert(text)) { "levels.csv line $line, column $name: '$text' is not $kind" }

        fun int(name: String): Int = read(name, "a whole number", text(name), String::toIntOrNull)
        fun float(name: String): Float = read(name, "a number", text(name), String::toFloatOrNull)
        private fun items(name: String) = text(name).split(';').map { it.trim() }.filter { it.isNotEmpty() }
        fun ints(name: String) = items(name).map { read(name, "a whole number", it, String::toIntOrNull) }
        fun floats(name: String) = items(name).map { read(name, "a number", it, String::toFloatOrNull) }

        fun toLevel() = LevelSpec(
            number = int("number"),
            startSquad = int("startSquad"),
            cardRate = float("cardRate"),
            minusEvery = int("minusEvery"),
            minusValue = int("minusValue"),
            gates = ints("gates"),
            iceHealth = ints("iceHealth"),
            bonusCards = int("bonusCards"),
            waveHealth = floats("waveHealth"),
            rowsPerWave = int("rowsPerWave"),
            columns = int("columns"),
            waveGap = int("waveGap"),
            hordeSpeed = float("hordeSpeed"),
            startDepth = float("startDepth"),
            runnerShare = float("runnerShare"),
            armourShare = float("armourShare"),
            bossHealth = int("bossHealth"),
            twoStars = int("twoStars"),
            threeStars = int("threeStars"),
            hint = text("hint"),
        )
    }
}
