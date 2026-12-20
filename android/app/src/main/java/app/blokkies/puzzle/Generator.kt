package app.blokkies.puzzle

import app.blokkies.puzzle.CellType.CLUE
import app.blokkies.puzzle.CellType.EMPTY
import app.blokkies.puzzle.CellType.LETTER
import app.blokkies.puzzle.CellType.STOP

/**
 * Freeform crossword generator, ported from the web prototype (prototypes/crossword/gen.js).
 * Words are placed one by one where they cross the most existing letters. The same seed
 * always gives the same grid, which is how the daily puzzle is the same on every phone.
 */
object Generator {
    fun generate(entries: List<Entry>, seed: Int, style: Style, rows: Int = 21, cols: Int = 15, tries: Int = 8): Puzzle {
        var best: Attempt? = null
        for (t in 0 until tries) {
            val a = Attempt(entries, rows, cols, style, Mulberry32(seed + t * 7919))
            a.run()
            if (best == null || a.filled > best.filled) best = a
        }
        return best!!.toPuzzle()
    }

    private class Placed(val entry: Entry, val r: Int, val c: Int, val down: Boolean)

    private class Attempt(
        val list: List<Entry>, val rows: Int, val cols: Int, val style: Style, val rand: Mulberry32,
    ) {
        val n = rows * cols
        val arrow = style == Style.ARROW
        val ch = CharArray(n) { ' ' }
        val ty = ByteArray(n)
        val aw = IntArray(n) { -1 }
        val dw = IntArray(n) { -1 }
        val cA = IntArray(n) { -1 }
        val cD = IntArray(n) { -1 }
        val placed = ArrayList<Placed>()
        val used = HashSet<String>()
        val byLetter = Array(26) { ArrayList<Int>() }
        var filled = 0

        /** Number of crossings if [w] fits at (r, c), or -1 if it doesn't. */
        fun check(w: String, r: Int, c: Int, down: Boolean): Int {
            val dr = if (down) 1 else 0
            val dc = 1 - dr
            val len = w.length
            if (r < 0 || c < 0) return -1
            val er = r + dr * (len - 1)
            val ec = c + dc * (len - 1)
            if (er >= rows || ec >= cols) return -1
            val br = r - dr
            val bc = c - dc
            if (arrow) {
                if (br < 0 || bc < 0) return -1
                val bi = br * cols + bc
                val t = ty[bi]
                if (t == LETTER) return -1
                if (t == CLUE && (if (down) cD[bi] else cA[bi]) != -1) return -1
            } else if (br >= 0 && bc >= 0 && ty[br * cols + bc] == LETTER) return -1
            val ar = er + dr
            val ac = ec + dc
            if (ar < rows && ac < cols && ty[ar * cols + ac] == LETTER) return -1
            var x = 0
            for (k in 0 until len) {
                val rr = r + dr * k
                val cc = c + dc * k
                val i = rr * cols + cc
                when (ty[i]) {
                    LETTER -> {
                        if (ch[i] != w[k] || (if (down) dw[i] else aw[i]) != -1) return -1
                        x++
                    }
                    EMPTY -> if (down) {
                        if (cc > 0 && ty[i - 1] == LETTER) return -1
                        if (cc < cols - 1 && ty[i + 1] == LETTER) return -1
                    } else {
                        if (rr > 0 && ty[i - cols] == LETTER) return -1
                        if (rr < rows - 1 && ty[i + cols] == LETTER) return -1
                    }
                    else -> return -1
                }
            }
            return if (x == len) -1 else x
        }

        fun place(e: Entry, r: Int, c: Int, down: Boolean) {
            val id = placed.size
            val dr = if (down) 1 else 0
            val dc = 1 - dr
            val len = e.word.length
            for (k in 0 until len) {
                val i = (r + dr * k) * cols + c + dc * k
                if (ty[i] != LETTER) {
                    ty[i] = LETTER; ch[i] = e.word[k]; byLetter[e.word[k] - 'A'].add(i)
                }
                if (down) dw[i] = id else aw[i] = id
            }
            val br = r - dr
            val bc = c - dc
            if (arrow) {
                val bi = br * cols + bc
                ty[bi] = CLUE
                if (down) cD[bi] = id else cA[bi] = id
            } else if (br >= 0 && bc >= 0 && ty[br * cols + bc] == EMPTY) ty[br * cols + bc] = STOP
            val ar = r + dr * len
            val ac = c + dc * len
            if (ar < rows && ac < cols && ty[ar * cols + ac] == EMPTY) ty[ar * cols + ac] = STOP
            placed += Placed(e, r, c, down)
            used += e.word
        }

        fun best(e: Entry): Triple<Int, Int, Boolean>? {
            var top: Triple<Int, Int, Boolean>? = null
            var ts = -1.0
            val w = e.word
            for (k in w.indices) {
                for (i in byLetter[w[k] - 'A']) {
                    val r = i / cols
                    val c = i % cols
                    for (d in 0..1) {
                        val down = d == 1
                        val sr = if (down) r - k else r
                        val sc = if (down) c else c - k
                        val x = check(w, sr, sc, down)
                        if (x < 1) continue
                        var s = x * 10 + rand.next() * 4
                        if (arrow) {
                            val t = ty[(sr - d) * cols + sc - (1 - d)]
                            if (t == CLUE) s += 6 else if (t == STOP) s += 4
                        }
                        if (s > ts) { ts = s; top = Triple(sr, sc, down) }
                    }
                }
            }
            return top
        }

        fun shuffled(src: List<Entry>): MutableList<Entry> {
            val a = src.toMutableList()
            for (i in a.size - 1 downTo 1) {
                val j = (rand.next() * (i + 1)).toInt()
                val tmp = a[i]; a[i] = a[j]; a[j] = tmp
            }
            return a
        }

        fun run() {
            val pool = shuffled(list)
            val first = pool.firstOrNull { it.word.length in 6..(cols - 2) } ?: pool.first()
            val fl = first.word.length
            if (rand.next() < 0.5) place(first, 1 + (rand.next() * (rows - fl - 1)).toInt(), cols / 2, true)
            else place(first, rows / 2, 1 + (rand.next() * (cols - fl - 1)).toInt(), false)

            for (pass in 0 until 6) {
                // First pass: longest words first, loosely (a random nudge of up to 3 letters).
                val order = if (pass == 0) {
                    pool.map { it to it.word.length + (rand.next() - 0.5) * 6 }.sortedByDescending { it.second }.map { it.first }
                } else shuffled(pool)
                var count = 0
                for (e in order) {
                    if (e.word in used || e.word.length > maxOf(rows, cols)) continue
                    val p = best(e) ?: continue
                    place(e, p.first, p.second, p.third)
                    count++
                }
                if (count == 0) break
            }
            filled = ty.count { it == LETTER || it == CLUE }
        }

        fun toPuzzle(): Puzzle {
            val number = IntArray(n)
            var num = 0
            for (i in 0 until n) {
                val sa = aw[i] != -1 && placed[aw[i]].let { it.r * cols + it.c == i }
                val sd = dw[i] != -1 && placed[dw[i]].let { it.r * cols + it.c == i }
                if (sa || sd) number[i] = ++num
            }
            val words = placed.mapIndexed { id, p ->
                Word(id, p.entry.word, p.entry.clue, p.r, p.c, p.down, number[p.r * cols + p.c])
            }
            return Puzzle(rows, cols, style, ty, ch, aw, dw, cA, cD, number, words, BooleanArray(n))
        }
    }
}
