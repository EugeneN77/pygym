package app.blokkies.game

import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.Word

/**
 * The rules of solving one puzzle: where the cursor is, what each square holds, checking and
 * revealing. Plain Kotlin so it can be tested without a phone. Empty squares hold ' '.
 */
class Game(val puzzle: Puzzle, val difficulty: Difficulty, saved: String? = null) {
    val entries: CharArray = CharArray(puzzle.size) { i ->
        when {
            puzzle.given[i] -> puzzle.solution[i]
            !puzzle.isLetter(i) -> ' '
            saved != null && i < saved.length && saved[i] in 'A'..'Z' -> saved[i]
            else -> ' '
        }
    }

    var cursor: Int = -1
        private set
    var down: Boolean = false
        private set
    var wrong: Set<Int> = emptySet()
        private set
    var solved: Boolean = false
        private set

    /** Across words by number, then down words by number: the order Next/Previous follow. */
    val orderedWords: List<Word> =
        puzzle.words.filter { !it.down }.sortedBy { it.number } + puzzle.words.filter { it.down }.sortedBy { it.number }

    init {
        val start = orderedWords.firstOrNull { w -> puzzle.cellsOf(w).any { entries[it] == ' ' } } ?: orderedWords.firstOrNull()
        if (start != null) select(start)
        afterChange()
    }

    fun currentWord(): Word? = if (cursor >= 0) puzzle.wordAt(cursor, down) else null

    fun entriesString(): String = String(entries)

    /** Share of the squares the player has to fill that are filled. */
    fun progress(): Float {
        var open = 0
        var filled = 0
        for (i in 0 until puzzle.size) if (puzzle.isLetter(i) && !puzzle.given[i]) {
            open++
            if (entries[i] != ' ') filled++
        }
        return if (open == 0) 1f else filled.toFloat() / open
    }

    fun tap(cell: Int) {
        if (cell !in 0 until puzzle.size || !puzzle.isLetter(cell)) return
        if (cell == cursor) {
            if (puzzle.wordAt(cell, !down) != null) down = !down
        } else moveTo(cell)
    }

    /** Style A: tapping a clue square selects its answer (top half across, bottom half down). */
    fun tapClue(cell: Int, lowerHalf: Boolean) {
        val a = puzzle.clueAcross[cell]
        val d = puzzle.clueDown[cell]
        val id = when {
            a >= 0 && d >= 0 -> if (lowerHalf) d else a
            a >= 0 -> a
            d >= 0 -> d
            else -> return
        }
        select(puzzle.words[id])
    }

    /** Selects [word] with the cursor on its first square that still needs a letter. */
    fun select(word: Word) {
        down = word.down
        val cells = puzzle.cellsOf(word)
        cursor = cells.firstOrNull { !puzzle.given[it] && entries[it] == ' ' }
            ?: cells.firstOrNull { !puzzle.given[it] } ?: cells[0]
    }

    fun nextWord(step: Int) {
        val cur = currentWord() ?: return
        val k = orderedWords.indexOf(cur)
        select(orderedWords[Math.floorMod(k + step, orderedWords.size)])
    }

    fun toggleDirection() {
        if (cursor >= 0 && puzzle.wordAt(cursor, !down) != null) down = !down
    }

    /** Arrow keys: first turn to face the arrow's direction, then step to the next letter square. */
    fun move(dRow: Int, dCol: Int) {
        if (cursor < 0) return
        val wantDown = dRow != 0
        if (wantDown != down && puzzle.wordAt(cursor, wantDown) != null) { down = wantDown; return }
        var r = cursor / puzzle.cols + dRow
        var c = cursor % puzzle.cols + dCol
        while (r in 0 until puzzle.rows && c in 0 until puzzle.cols) {
            val i = r * puzzle.cols + c
            if (puzzle.isLetter(i)) { cursor = i; if (puzzle.wordAt(i, down) == null) down = !down; return }
            r += dRow; c += dCol
        }
    }

    fun type(c: Char) {
        if (cursor < 0) return
        if (puzzle.given[cursor]) cursor = stepCell(cursor, 1).takeIf { it >= 0 } ?: return
        set(cursor, c)
        stepCell(cursor, 1).takeIf { it >= 0 }?.let { cursor = it }
        afterChange()
    }

    fun backspace() {
        if (cursor < 0) return
        if (entries[cursor] != ' ' && !puzzle.given[cursor]) set(cursor, ' ')
        else {
            val p = stepCell(cursor, -1)
            if (p >= 0) { cursor = p; set(p, ' ') }
        }
        afterChange()
    }

    /** Handwriting: puts [c] in [cell]. Returns false for squares that can't be written in. */
    fun write(cell: Int, c: Char): Boolean {
        if (cell !in 0 until puzzle.size || !puzzle.isLetter(cell) || puzzle.given[cell]) return false
        set(cell, c)
        if (cell != cursor) moveTo(cell)
        afterChange()
        return true
    }

    /** Marks every wrong letter; returns how many there are. */
    fun check(): Int {
        wrong = wrongCells()
        return wrong.size
    }

    fun revealLetter(): Boolean {
        if (!difficulty.canReveal || cursor < 0) return false
        set(cursor, puzzle.solution[cursor])
        afterChange()
        return true
    }

    fun revealWord(): Boolean {
        if (!difficulty.canReveal) return false
        val w = currentWord() ?: return false
        for (i in puzzle.cellsOf(w)) set(i, puzzle.solution[i])
        afterChange()
        return true
    }

    fun clearAll() {
        for (i in 0 until puzzle.size) if (puzzle.isLetter(i) && !puzzle.given[i]) entries[i] = ' '
        wrong = emptySet()
        afterChange()
    }

    private fun moveTo(cell: Int) {
        cursor = cell
        if (puzzle.wordAt(cell, down) == null) down = !down
    }

    private fun set(cell: Int, c: Char) {
        if (puzzle.given[cell]) return
        entries[cell] = c
        if (cell in wrong) wrong = wrong - cell
    }

    /** Next square in the current word that the player may change, or -1. */
    private fun stepCell(from: Int, step: Int): Int {
        val w = currentWord() ?: return -1
        val cells = puzzle.cellsOf(w)
        var k = cells.indexOf(from) + step
        while (k in cells.indices) {
            if (!puzzle.given[cells[k]]) return cells[k]
            k += step
        }
        return -1
    }

    private fun wrongCells(): Set<Int> =
        (0 until puzzle.size).filter { puzzle.isLetter(it) && entries[it] != ' ' && entries[it] != puzzle.solution[it] }.toSet()

    private fun afterChange() {
        if (difficulty.liveCheck) wrong = wrongCells()
        solved = (0 until puzzle.size).all { !puzzle.isLetter(it) || entries[it] == puzzle.solution[it] }
    }
}
