package app.blokkies.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ProgressStoreTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test
    fun roundTrip() {
        val s = ProgressStore(tmp.root)
        val p = Progress("AB  C", 125, solved = false)
        s.save("en:news:medium:d:2026-12-20", p)
        assertEquals(p, ProgressStore(tmp.root).load("en:news:medium:d:2026-12-20"))
    }

    @Test
    fun keepsSeparateKeys() {
        val s = ProgressStore(tmp.root)
        s.save("en:news:medium:n:5", Progress("A", 1, false))
        s.save("af:news:medium:n:5", Progress("B", 2, true))
        s.save("en:news:easy:n:5", Progress("C", 3, false))
        assertEquals("A", s.load("en:news:medium:n:5")!!.entries)
        assertEquals("B", s.load("af:news:medium:n:5")!!.entries)
        assertEquals("C", s.load("en:news:easy:n:5")!!.entries)
    }

    @Test
    fun missingIsNull() {
        assertNull(ProgressStore(tmp.root).load("en:arrow:hard:n:1"))
    }

    @Test
    fun overwriteKeepsLatest() {
        val s = ProgressStore(tmp.root)
        s.save("k:a:b:n:1", Progress("A", 1, false))
        s.save("k:a:b:n:1", Progress("AB", 2, true))
        assertEquals(Progress("AB", 2, true), s.load("k:a:b:n:1"))
    }

    @Test
    fun corruptFileIsNull() {
        val s = ProgressStore(tmp.root)
        s.save("en:news:medium:n:9", Progress("A", 1, false))
        tmp.root.listFiles()!!.first().writeText("{not json")
        assertNull(s.load("en:news:medium:n:9"))
    }
}
