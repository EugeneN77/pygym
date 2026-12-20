package app.blokkies.puzzle

object PuzzleFactory {
    /** Builds the puzzle for [spec]: words filtered by difficulty, then some letters filled in. */
    fun make(spec: PuzzleSpec, entries: List<Entry>): Puzzle {
        val d = spec.difficulty
        val p = Generator.generate(entries.filter { d.allows(it.word) }, spec.seed, spec.style)
        val rand = Mulberry32(spec.seed xor 0x5bd1e995)
        for (i in 0 until p.size) if (p.isLetter(i) && rand.next() < d.giveRatio) p.given[i] = true
        return p
    }
}
