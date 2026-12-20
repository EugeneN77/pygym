package app.blokkies.puzzle

enum class Style(val code: String) { ARROW("arrow"), NEWS("news") }

object CellType {
    const val EMPTY: Byte = 0
    const val LETTER: Byte = 1
    /** Square that must stay empty because an answer ends or starts next to it. */
    const val STOP: Byte = 2
    /** Style A square holding up to two clues: across (top) and down (bottom). */
    const val CLUE: Byte = 3
}

data class Word(
    val id: Int,
    val answer: String,
    val clue: String,
    val row: Int,
    val col: Int,
    val down: Boolean,
    val number: Int,
) {
    val length: Int get() = answer.length
}

/** A finished grid. Arrays are indexed by `row * cols + col`; -1 means "none". */
class Puzzle(
    val rows: Int,
    val cols: Int,
    val style: Style,
    val type: ByteArray,
    val solution: CharArray,
    val acrossWord: IntArray,
    val downWord: IntArray,
    val clueAcross: IntArray,
    val clueDown: IntArray,
    val number: IntArray,
    val words: List<Word>,
    val given: BooleanArray,
) {
    val size: Int get() = rows * cols

    fun isLetter(cell: Int): Boolean = type[cell] == CellType.LETTER

    fun cellsOf(w: Word): IntArray =
        IntArray(w.length) { k -> if (w.down) (w.row + k) * cols + w.col else w.row * cols + w.col + k }

    fun wordAt(cell: Int, down: Boolean): Word? {
        val id = if (down) downWord[cell] else acrossWord[cell]
        return if (id >= 0) words[id] else null
    }
}
