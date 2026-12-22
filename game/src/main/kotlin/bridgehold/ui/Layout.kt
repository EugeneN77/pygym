package bridgehold.ui

import kotlin.math.min

/** A rectangle in pixels, with y counted upwards from the bottom of the screen. */
data class Box(val x: Float, val y: Float, val width: Float, val height: Float) {
    val right get() = x + width
    val top get() = y + height
    val centreX get() = x + width / 2
    val centreY get() = y + height / 2

    fun contains(px: Float, py: Float) = px in x..right && py in y..top

    fun overlaps(other: Box) = x < other.right && other.x < right && y < other.top && other.y < top
}

/** The screen, and the parts of it covered by a camera cut-out. */
class Frame(val width: Float, val height: Float, cutTop: Float = 0f, cutBottom: Float = 0f) {
    val top = height - cutTop
    val bottom = cutBottom

    /** Everything is measured in units: at least 360 fit across the screen and 640 up it. */
    val unit = min(width / 360f, (top - bottom) / 640f)

    /** The middle strip that holds menus, also on wide tablets. */
    val left = width / 2 - 180f * unit

    /** A box measured in units from the left of the middle strip and the given height in pixels. */
    fun box(x: Float, y: Float, width: Float, height: Float) = Box(left + x * unit, y, width * unit, height * unit)
}

/** All 30 levels on one screen: three bridges with two rows of five each. */
class MapLayout(frame: Frame) {
    private val u = frame.unit
    val settings = frame.box(292f, frame.top - 66f * u, 58f, 58f)
    val title = frame.box(12f, frame.top - 66f * u, 272f, 58f)
    val play = frame.box(50f, frame.bottom + 14f * u, 260f, 62f)
    val banners = ArrayList<Box>()
    val panels = ArrayList<Box>()
    val levels = ArrayList<Box>()

    init {
        val top = title.y - 6f * u
        val section = min((top - play.top - 8f * u) / 3 / u, 206f)
        val spare = (top - play.top - 8f * u) - 3 * section * u
        val node = min((section - 38f) / 2, 84f)
        for (bridge in 0 until 3) {
            val sectionTop = top - spare / 2 - bridge * section * u
            panels += frame.box(8f, sectionTop - (section - 6f) * u, 344f, section - 6f)
            banners += frame.box(18f, sectionTop - 22f * u, 324f, 20f)
            for (i in 0 until 10) {
                val y = sectionTop - (24f + (i / 5 + 1) * node + i / 5 * 3f) * u
                levels += frame.box(17f + i % 5 * 66.5f, y, 60f, node)
            }
        }
    }
}

class HudLayout(frame: Frame) {
    private val u = frame.unit
    val pause = Box(10f * u, frame.top - 68f * u, 58f * u, 58f * u)

    /** Level progress, or the boss's health once he is on the bridge. */
    val bar = Box(pause.right + 12f * u, frame.top - 32f * u, frame.width - pause.right - 26f * u, 22f * u)
    val hint = frame.box(30f, frame.bottom + (frame.top - frame.bottom) * 0.34f, 300f, 74f)
}

/** A window in the middle of the screen with a title, room for something, and buttons below. */
class PanelLayout(frame: Frame, buttons: Int, extra: Float = 0f) {
    private val u = frame.unit
    private val height = 78f + extra + buttons * 70f + 10f
    val panel = frame.box(30f, frame.bottom + (frame.top - frame.bottom - height * u) / 2, 300f, height)
    val title = Box(panel.x + 12f * u, panel.top - 66f * u, panel.width - 24f * u, 52f * u)
    val content = Box(panel.x + 16f * u, title.y - extra * u, panel.width - 32f * u, extra * u)
    val buttons = List(buttons) { Box(panel.x + 24f * u, panel.y + (16f + (buttons - 1 - it) * 70f) * u, panel.width - 48f * u, 60f * u) }
}

class SettingsLayout(frame: Frame) {
    private val u = frame.unit
    val title = frame.box(20f, frame.top - 90f * u, 320f, 60f)
    val sound = frame.box(30f, title.y - 84f * u, 300f, 62f)
    val vibration = frame.box(30f, sound.y - 74f * u, 300f, 62f)
    val back = frame.box(50f, frame.bottom + 24f * u, 260f, 62f)
    val notes = Box(sound.x, back.top + 16f * u, sound.width, vibration.y - back.top - 32f * u)
}
