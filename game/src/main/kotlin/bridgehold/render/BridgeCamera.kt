package bridgehold.render

import bridgehold.rules.Bridge
import com.badlogic.gdx.graphics.PerspectiveCamera
import com.badlogic.gdx.math.MathUtils
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

/** Rows curve: the middle is further away than the sides, more so in the distance. */
fun curvedZ(u: Float, depth: Float): Float {
    val side = min(abs(u), 1f)
    return -depth + 0.35f * Bridge.halfWidth(depth) * MathUtils.clamp(depth / 14f, 0f, 1f) * side * side
}

/** Looks up the bridge from behind and above the squad. World x is right, y is up, -z is up the bridge. */
class BridgeCamera {
    val view = PerspectiveCamera()

    /** How far a finger movement of one pixel reaches along the squad line. */
    var worldPerPixel = 0f
        private set
    private var x = 0f

    fun fit(width: Int, height: Int) {
        val aspect = width / height.toFloat()
        // Wide enough for all three lanes, and tall enough to reach the last gate.
        val halfHeight = max(HALF_VIEW / SQUAD_DISTANCE / aspect, LEAST_HALF_HEIGHT)
        view.viewportWidth = width.toFloat()
        view.viewportHeight = height.toFloat()
        view.fieldOfView = 2f * atan(halfHeight) * MathUtils.radiansToDegrees
        view.near = 2f
        view.far = 160f
        worldPerPixel = 2f * halfHeight * aspect * SQUAD_DISTANCE / width
        place(0f, 0f)
    }

    /** Drifts a little towards the squad, so the side it is on gets more room. */
    fun follow(squadX: Float, seconds: Float, shakeX: Float = 0f, shakeY: Float = 0f) {
        x += (squadX * FOLLOW - x) * (1f - exp(-5f * seconds))
        place(shakeX, shakeY)
    }

    private fun place(shakeX: Float, shakeY: Float) {
        val cos = MathUtils.cosDeg(PITCH)
        val sin = MathUtils.sinDeg(PITCH)
        val reach = SQUAD_DISTANCE + AIM_DEPTH * cos
        view.position.set(x + shakeX, reach * sin + shakeY, reach * cos - AIM_DEPTH)
        view.direction.set(0f, -sin, -cos)
        view.up.set(0f, cos, -sin)
        view.update()
    }

    private companion object {
        const val PITCH = 41f
        const val SQUAD_DISTANCE = 21f

        /** The spot on the bridge at the centre of the screen. */
        const val AIM_DEPTH = 10f
        const val FOLLOW = 0.1f
        val HALF_VIEW = Bridge.halfWidth(0f) + 2.75f
        const val LEAST_HALF_HEIGHT = 0.47f
    }
}
