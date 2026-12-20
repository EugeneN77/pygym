package app.blokkies.puzzle

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GeneratorTest {
    @Test
    fun rngMatchesPrototype() {
        val r = Mulberry32(1234567)
        assertEquals(0.60746793099679053, r.next(), 1e-15)
        assertEquals(0.19144689152017236, r.next(), 1e-15)
        assertEquals(0.43751312675885856, r.next(), 1e-15)
    }

    @Test
    fun fnvMatchesPrototype() {
        assertEquals(963270499, fnv1a("en:news:medium:d:2026-12-20"))
    }

    @Test
    fun validGrids() {
        for (lang in listOf("en", "af")) for (style in Style.entries) {
            val entries = TestWords.of(lang)
            val clueOf = entries.associate { it.word to it.clue }
            for (seed in 1..200) {
                val p = Generator.generate(entries, seed * 7777, style)
                val ctx = "$lang $style seed $seed"
                assertGridValid(p, clueOf, ctx)
            }
        }
    }

    @Test
    fun deterministic() {
        val e = TestWords.of("en")
        val a = Generator.generate(e, 42, Style.ARROW)
        val b = Generator.generate(e, 42, Style.ARROW)
        assertArrayEquals(a.solution, b.solution)
        assertEquals(a.words, b.words)
    }

    @Test
    fun fillsPage() {
        for (lang in listOf("en", "af")) for (style in Style.entries) {
            val e = TestWords.of(lang)
            val avg = (1..20).map { s ->
                val p = Generator.generate(e, s * 31337, style)
                p.type.count { it == CellType.LETTER }
            }.average()
            val min = if (style == Style.NEWS) 140 else 125
            assertTrue("$lang $style average letters $avg < $min", avg >= min)
        }
    }

    companion object {
        fun assertGridValid(p: Puzzle, clueOf: Map<String, String>, ctx: String) {
            val n = p.rows * p.cols
            assertEquals(21, p.rows); assertEquals(15, p.cols)
            for (i in 0 until n) if (p.type[i] == CellType.LETTER)
                assertTrue("$ctx: letter $i in no word", p.acrossWord[i] >= 0 || p.downWord[i] >= 0)
            val answers = HashSet<String>()
            for (w in p.words) {
                assertTrue("$ctx: repeated ${w.answer}", answers.add(w.answer))
                assertEquals("$ctx: clue for ${w.answer}", clueOf[w.answer], w.clue)
                val cells = p.cellsOf(w)
                assertEquals(w.answer, String(CharArray(w.length) { p.solution[cells[it]] }))
            }
            // Every maximal run of 2+ letters, across or down, is exactly one word.
            for (down in listOf(false, true)) {
                val lines = if (down) p.cols else p.rows
                val len = if (down) p.rows else p.cols
                for (line in 0 until lines) {
                    var k = 0
                    while (k < len) {
                        val idx = { j: Int -> if (down) j * p.cols + line else line * p.cols + j }
                        if (p.type[idx(k)] != CellType.LETTER) { k++; continue }
                        var e = k
                        while (e + 1 < len && p.type[idx(e + 1)] == CellType.LETTER) e++
                        if (e > k) {
                            val w = p.wordAt(idx(k), down)
                            assertTrue("$ctx: run at line $line [$k..$e] down=$down is not a word",
                                w != null && w.length == e - k + 1 && p.cellsOf(w)[0] == idx(k))
                        }
                        k = e + 1
                    }
                }
            }
            if (p.style == Style.ARROW) {
                for (w in p.words) {
                    val clueCell = (w.row - if (w.down) 1 else 0) * p.cols + w.col - if (w.down) 0 else 1
                    assertEquals("$ctx: clue cell type", CellType.CLUE, p.type[clueCell])
                    val slot = if (w.down) p.clueDown[clueCell] else p.clueAcross[clueCell]
                    assertEquals("$ctx: clue slot", w.id, slot)
                }
            } else {
                val starts = (0 until n).filter { p.number[it] > 0 }
                assertEquals("$ctx: numbering", (1..starts.size).toList(), starts.map { p.number[it] })
            }
        }
    }
}
