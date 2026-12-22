package bridgehold

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.NullSource
import org.junit.jupiter.params.provider.ValueSource

class ProgressTest {
    @Test
    fun `winning unlocks the next level and keeps the best stars`() {
        val progress = Progress()
        assertEquals(1, progress.unlocked)
        progress.won(1, 3)
        progress.won(1, 1)
        assertEquals(2, progress.unlocked)
        assertEquals(3, progress.stars(1))
        assertEquals(0, progress.stars(2))
        assertEquals(3, progress.totalStars)
    }

    @Test
    fun `replaying an early level does not lock later ones`() {
        val progress = Progress()
        for (level in 1..5) progress.won(level, 2)
        progress.won(2, 3)
        assertEquals(6, progress.unlocked)
    }

    @Test
    fun `winning the last level stays at the last level`() {
        val progress = Progress()
        for (level in 1..30) progress.won(level, 1)
        assertEquals(30, progress.unlocked)
        assertEquals(1, progress.stars(30))
    }

    @Test
    fun `save and load round trip`() {
        val progress = Progress()
        progress.won(1, 3)
        progress.won(2, 1)
        progress.sound = false
        progress.vibration = false
        val loaded = Progress.load(progress.save())
        assertEquals(3, loaded.unlocked)
        assertEquals(listOf(3, 1, 0), (1..3).map { loaded.stars(it) })
        assertFalse(loaded.sound)
        assertFalse(loaded.vibration)
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(
        strings = ["", "   ", "\u0000\u0001garbage", "version=1", "version=99\nsomething=new", "version=1\nunlocked=abc\nstars=x,y\nsound=maybe", "version=1\nunlocked=-4", "=\n=\n="],
    )
    fun `damaged, empty or missing data gives safe defaults`(text: String?) {
        val progress = Progress.load(text)
        assertEquals(1, progress.unlocked)
        assertEquals(0, progress.totalStars)
        assertTrue(progress.sound)
        assertTrue(progress.vibration)
    }

    @Test
    fun `a newer version keeps what it can still read`() {
        val progress = Progress.load("version=2\nunlocked=7\nstars=3,3,2,1,1,1\nsound=false\nskins=4")
        assertEquals(7, progress.unlocked)
        assertEquals(11, progress.totalStars)
        assertFalse(progress.sound)
    }

    @Test
    fun `numbers out of range are brought back into range`() {
        val progress = Progress.load("version=1\nunlocked=500\nstars=9,-2,3")
        assertEquals(30, progress.unlocked)
        assertEquals(listOf(3, 0, 3), (1..3).map { progress.stars(it) })
    }
}
