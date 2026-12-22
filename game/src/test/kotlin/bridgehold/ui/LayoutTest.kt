package bridgehold.ui

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class LayoutTest {
    /** Width, height, pixels per dp, cut-out at the top, cut-out at the bottom. */
    @ParameterizedTest
    @CsvSource(
        "1080,2400,2.75,110,0", "1080,2640,2.75,140,60", "1080,1920,3,0,0", "720,1600,2,80,0",
        "1536,2048,2,0,0", "1600,2560,2,0,0", "480,800,1.5,0,0", "1812,2176,2.6,0,0",
    )
    fun `buttons stay on screen, clear of the cut-out, big enough and apart`(w: Int, h: Int, density: Float, top: Int, bottom: Int) {
        val frame = Frame(w.toFloat(), h.toFloat(), top.toFloat(), bottom.toFloat())
        val screens = mapOf(
            "map" to MapLayout(frame).let { it.levels + it.play + it.settings },
            "play" to listOf(HudLayout(frame).pause),
            "pause" to PanelLayout(frame, buttons = 3).buttons,
            "win" to PanelLayout(frame, buttons = 3, extra = 150f).buttons,
            "settings" to SettingsLayout(frame).let { listOf(it.sound, it.vibration, it.back) },
        )
        for ((name, boxes) in screens) {
            for ((i, box) in boxes.withIndex()) {
                assertTrue(box.x >= 0 && box.right <= w && box.y >= bottom && box.top <= h - top, "$name button $i is at $box")
                assertTrue(minOf(box.width, box.height) >= 48 * density, "$name button $i is ${box.width / density} x ${box.height / density} dp")
                for (other in boxes.drop(i + 1)) assertTrue(!box.overlaps(other), "$name: $box covers $other")
            }
        }
    }

    @ParameterizedTest
    @CsvSource("1080,2400,110,0", "1080,1920,0,0", "1536,2048,0,0", "480,800,0,0")
    fun `texts and panels have room`(w: Int, h: Int, top: Int, bottom: Int) {
        val frame = Frame(w.toFloat(), h.toFloat(), top.toFloat(), bottom.toFloat())
        val map = MapLayout(frame)
        assertEquals(30, map.levels.size)
        for ((i, banner) in map.banners.withIndex()) {
            assertTrue(map.levels.none { it.overlaps(banner) }, "banner $i")
            assertTrue(banner.height >= 16 * frame.unit, "banner $i is ${banner.height / frame.unit} high")
        }
        assertTrue(map.levels.none { it.overlaps(map.title) })
        val hud = HudLayout(frame)
        assertTrue(!hud.bar.overlaps(hud.pause) && hud.bar.width > 200 * frame.unit)
        val panel = PanelLayout(frame, buttons = 3, extra = 150f)
        for (button in panel.buttons) assertTrue(button.y > panel.panel.y && button.top < panel.content.y)
        assertTrue(panel.panel.top <= h - top && panel.panel.y >= bottom)
        assertTrue(SettingsLayout(frame).notes.height > 180 * frame.unit)
    }
}
