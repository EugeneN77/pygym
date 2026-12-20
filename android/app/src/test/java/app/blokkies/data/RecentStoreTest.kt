package app.blokkies.data

import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class RecentStoreTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test
    fun newestFirstUniqueMax12() {
        val f = File(tmp.root, "recent.json")
        val s = RecentStore(f)
        for (i in 1..15) s.push("en:news:medium:n:$i")
        s.push("en:news:medium:n:10")
        val list = RecentStore(f).list()
        assertEquals(12, list.size)
        assertEquals("en:news:medium:n:10", list[0])
        assertEquals("en:news:medium:n:15", list[1])
        assertEquals(list.toSet().size, list.size)
        assertEquals("en:news:medium:n:4", list.last())
    }

    @Test
    fun emptyWhenMissing() {
        assertEquals(emptyList<String>(), RecentStore(File(tmp.root, "none.json")).list())
    }
}
