package app.blokkies.puzzle

import org.junit.Assert.assertEquals
import org.junit.Test

class WordListTest {
    @Test
    fun normalizesAccents() {
        assertEquals("WERELD", normalizeWord("Wêreld"))
        assertEquals("SPIEEL", normalizeWord("spieël"))
        assertEquals("NA", normalizeWord("n a!"))
    }

    @Test
    fun parsesAndDedupes() {
        val list = parseWordList("KAT\tMiaau-dier\nkat\tdup\nBY\tx\n# comment\n\nHOND\tBlaffer\n")
        assertEquals(listOf(Entry("KAT", "Miaau-dier"), Entry("HOND", "Blaffer")), list)
    }

    @Test
    fun keepsClueAccents() {
        assertEquals("Wêreldsee", parseWordList("OSEAAN\tWêreldsee").single().clue)
    }
}
