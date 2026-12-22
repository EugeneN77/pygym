package bridgehold.render

import bridgehold.rules.Bridge
import bridgehold.rules.SideLanes
import bridgehold.rules.Squad
import bridgehold.ui.Frame
import bridgehold.ui.HudLayout
import com.badlogic.gdx.math.Vector3
import com.badlogic.gdx.utils.GdxNativesLoader
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class BridgeCameraTest {
    init {
        GdxNativesLoader.load()
    }

    private fun camera(w: Int, h: Int, squadX: Float = 0f) = BridgeCamera().apply {
        fit(w, h)
        follow(squadX, 10f)
    }

    /** Where a point lands on the screen, from -1 to 1 in both directions. */
    private fun BridgeCamera.see(x: Float, depth: Float): Vector3 = Vector3(x, 0f, -depth).prj(view.combined)

    @ParameterizedTest
    @CsvSource("1080,2400", "1080,1920", "720,1600", "1536,2048", "1080,2520")
    fun `all three lanes are on screen`(w: Int, h: Int) {
        val camera = camera(w, h)
        val edge = Bridge.halfWidth(0f) + 2f
        for (x in listOf(-edge, edge)) {
            val at = camera.see(x, 0f)
            assertTrue(at.x in -1f..1f && at.y in -0.85f..-0.3f, "squad line at $at")
        }
        val far = camera.see(0f, 44f)
        assertTrue(far.y in 0.4f..0.92f, "last gate at $far")
    }

    @ParameterizedTest
    @CsvSource("1080,2400", "1536,2048")
    fun `the squad stays on screen at both ends`(w: Int, h: Int) {
        for (u in listOf(-Squad.MAX_U, Squad.MAX_U)) {
            val x = Bridge.worldX(u, 0f)
            val at = camera(w, h, x).see(x, 0f)
            assertTrue(at.x in -0.95f..0.95f, "squad at $at")
        }
    }

    @ParameterizedTest
    @CsvSource("1080,2400", "1536,2048")
    fun `world per pixel matches the squad line`(w: Int, h: Int) {
        val camera = camera(w, h)
        val pixels = (camera.see(1f, 0f).x - camera.see(0f, 0f).x) / 2f * w
        assertEquals(1f / pixels, camera.worldPerPixel, 0.0002f)
    }

    @ParameterizedTest
    @CsvSource("1080,2400", "1080,1920", "1536,2048")
    fun `both side lanes stay visible from either end`(w: Int, h: Int) {
        for (u in listOf(-Squad.MAX_U, Squad.MAX_U)) {
            val camera = camera(w, h, Bridge.worldX(u, 0f))
            for (depth in listOf(0f, SideLanes.ICE_DEPTH, 40f)) for (side in listOf(-1f, 1f)) {
                val at = camera.see(Bridge.worldX(side * Bridge.OUTER_EDGE, depth), depth)
                assertTrue(at.x in -1f..1f, "side $side at depth $depth is at ${at.x} with the squad at $u")
            }
        }
    }

    @ParameterizedTest
    @CsvSource("1080,2400,110", "1080,1920,0", "720,1600,80", "1536,2048,0", "1080,2640,140", "480,800,0")
    fun `the last gate is clear of the bar at the top`(w: Int, h: Int, cutOut: Int) {
        val hud = HudLayout(Frame(w.toFloat(), h.toFloat(), cutOut.toFloat()))
        val camera = BridgeCamera().apply { fit(w, h, clear = h - hud.bar.y) }
        val gateTop = Vector3(0f, 2.9f, -44f).prj(camera.view.combined)
        val pixels = (gateTop.y + 1f) / 2f * h
        assertTrue(pixels < hud.bar.y, "gate top at $pixels, bar starts at ${hud.bar.y}")
        val squad = camera.see(0f, 0f)
        assertTrue(squad.y in -0.65f..-0.35f, "squad at ${squad.y}")
    }
}
