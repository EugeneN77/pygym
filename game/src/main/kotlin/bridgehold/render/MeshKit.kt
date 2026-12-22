package bridgehold.render

import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.math.Matrix4
import com.badlogic.gdx.math.Vector3
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

class ModelData(val vertices: FloatArray, val indices: ShortArray) {
    val triangles: Int get() = indices.size / 3
}

/**
 * Builds low-poly models out of boxes, balls and tubes.
 *
 * Each vertex holds position, normal, colour, and how it swings when walking: the height it
 * turns around and how far. A colour's alpha says how much of the per-figure tint it takes.
 * A vertex without a normal glows instead of being lit.
 */
class MeshKit {
    private val vertices = ArrayList<Float>()
    private val indices = ArrayList<Short>()
    private var colour = 0f
    private var pivotY = 0f
    private var swing = 0f
    private var glowing = false
    private val place = Matrix4()

    fun paint(rgb: Int, tint: Float = 0f, glow: Boolean = false) {
        colour = Color.toFloatBits((rgb shr 16 and 255) / 255f, (rgb shr 8 and 255) / 255f, (rgb and 255) / 255f, tint)
        glowing = glow
    }

    /** Parts made inside [make] swing around height [pivot] while walking. */
    fun limb(pivot: Float, amount: Float, make: () -> Unit) {
        pivotY = pivot
        swing = amount
        make()
        pivotY = 0f
        swing = 0f
    }

    /** Moves and turns (in degrees) everything made inside [make]. */
    fun at(x: Float, y: Float, z: Float, yaw: Float = 0f, pitch: Float = 0f, roll: Float = 0f, make: () -> Unit) {
        val before = Matrix4(place)
        place.translate(x, y, z).rotate(Vector3.Y, yaw).rotate(Vector3.X, pitch).rotate(Vector3.Z, roll)
        make()
        place.set(before)
    }

    private fun vertex(position: Vector3, normal: Vector3): Int {
        val p = Vector3(position).mul(place)
        val n = if (glowing) Vector3() else Vector3(normal).rot(place).nor()
        vertices += listOf(p.x, p.y, p.z, n.x, n.y, n.z, colour, pivotY, swing)
        return vertices.size / VERTEX - 1
    }

    private fun triangle(a: Int, b: Int, c: Int) {
        indices += listOf(a.toShort(), b.toShort(), c.toShort())
    }

    private fun flat(vararg corners: Vector3) {
        val normal = Vector3(corners[1]).sub(corners[0]).crs(Vector3(corners[2]).sub(corners[0])).nor()
        val first = corners.map { vertex(it, normal) }.first()
        for (i in 2 until corners.size) triangle(first, first + i - 1, first + i)
    }

    /** A box centred on x and z, standing on [y]. [taper] scales the top. */
    fun box(x: Float, y: Float, z: Float, w: Float, h: Float, d: Float, taper: Float = 1f, taperZ: Float = taper) {
        fun corner(sx: Int, up: Boolean, sz: Int) = Vector3(
            x + sx * w / 2 * (if (up) taper else 1f), if (up) y + h else y, z + sz * d / 2 * (if (up) taperZ else 1f),
        )
        val lbf = corner(-1, false, 1); val rbf = corner(1, false, 1); val rtf = corner(1, true, 1); val ltf = corner(-1, true, 1)
        val lbb = corner(-1, false, -1); val rbb = corner(1, false, -1); val rtb = corner(1, true, -1); val ltb = corner(-1, true, -1)
        flat(lbf, rbf, rtf, ltf)
        flat(rbb, lbb, ltb, rtb)
        flat(rbf, rbb, rtb, rtf)
        flat(lbb, lbf, ltf, ltb)
        flat(ltf, rtf, rtb, ltb)
        flat(lbb, rbb, rbf, lbf)
    }

    /** A ball, or with [from] above -1 only its upper part: 0 gives a dome. */
    fun ball(x: Float, y: Float, z: Float, rx: Float, ry: Float = rx, rz: Float = rx, sides: Int = 8, rings: Int = 5, from: Float = -1f) {
        val start = if (from <= -1f) -PI.toFloat() / 2 else kotlin.math.asin(from)
        val grid = Array(rings + 1) { r ->
            val lat = start + (PI.toFloat() / 2 - start) * r / rings
            IntArray(sides + 1) { s ->
                val lon = 2 * PI.toFloat() * s / sides
                val n = Vector3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon))
                vertex(Vector3(x + n.x * rx, y + n.y * ry, z + n.z * rz), Vector3(n.x / rx, n.y / ry, n.z / rz))
            }
        }
        for (r in 0 until rings) for (s in 0 until sides) {
            val a = grid[r][s]; val b = grid[r][s + 1]; val c = grid[r + 1][s + 1]; val d = grid[r + 1][s]
            if (r > 0 || from > -1f) triangle(a, b, c)
            if (r < rings - 1) triangle(a, c, d)
        }
    }

    /** A tube between two points, thinner or thicker at the end if [r1] differs from [r0]. */
    fun tube(
        x0: Float, y0: Float, z0: Float, x1: Float, y1: Float, z1: Float,
        r0: Float, r1: Float = r0, sides: Int = 6, capStart: Boolean = true, capEnd: Boolean = true,
    ) {
        val from = Vector3(x0, y0, z0)
        val to = Vector3(x1, y1, z1)
        val axis = Vector3(to).sub(from).nor()
        val side = Vector3(if (abs(axis.y) < 0.9f) Vector3.Y else Vector3.X).crs(axis).nor()
        val up = Vector3(axis).crs(side).nor()
        fun out(s: Int): Vector3 {
            val a = 2 * PI.toFloat() * s / sides
            return Vector3(side).scl(cos(a)).mulAdd(up, sin(a))
        }
        val low = IntArray(sides + 1) { vertex(Vector3(from).mulAdd(out(it), r0), out(it)) }
        val high = IntArray(sides + 1) { vertex(Vector3(to).mulAdd(out(it), r1), out(it)) }
        for (s in 0 until sides) {
            if (r0 > 0f) triangle(low[s], low[s + 1], high[s + 1])
            if (r1 > 0f) triangle(low[s], high[s + 1], high[s])
        }
        if (capStart && r0 > 0f) flat(*Array(sides) { Vector3(from).mulAdd(out(sides - it), r0) })
        if (capEnd && r1 > 0f) flat(*Array(sides) { Vector3(to).mulAdd(out(it), r1) })
    }

    fun build() = ModelData(vertices.toFloatArray(), indices.toShortArray())

    companion object {
        /** Floats per vertex. */
        const val VERTEX = 9
    }
}

fun model(make: MeshKit.() -> Unit): ModelData = MeshKit().apply(make).build()
