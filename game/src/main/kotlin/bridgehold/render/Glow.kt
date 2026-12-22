package bridgehold.render

import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.Mesh
import com.badlogic.gdx.graphics.PerspectiveCamera
import com.badlogic.gdx.graphics.VertexAttribute
import com.badlogic.gdx.graphics.VertexAttributes.Usage
import com.badlogic.gdx.math.Vector3
import com.badlogic.gdx.utils.Disposable

/** Collects soft glowing shapes during a frame and draws them together. */
class Glow : Disposable {
    private val shader = Shaders.glow()
    private val mesh = Mesh(true, 4, 6, VertexAttribute(Usage.Position, 2, "a_corner"))
    private val data = FloatArray(MOST * SIZE)
    private var count = 0
    private val right = Vector3()

    init {
        mesh.setVertices(floatArrayOf(-0.5f, -0.5f, 0.5f, -0.5f, 0.5f, 0.5f, -0.5f, 0.5f))
        mesh.setIndices(shortArrayOf(0, 1, 2, 0, 2, 3))
        mesh.enableInstancedRendering(
            false, MOST,
            VertexAttribute(Usage.Generic, 4, "i_at"),
            VertexAttribute(Usage.Generic, 4, "i_shape"),
            VertexAttribute(Usage.Generic, 4, "i_colour"),
        )
    }

    /**
     * [cover] 0 adds light on top of the scene, 1 hides what is behind like smoke does.
     * [flat] lays the shape on the bridge. [hard] gives it a crisp edge.
     */
    fun add(
        x: Float, y: Float, z: Float, length: Float, width: Float, colour: Color, strength: Float,
        turn: Float = 0f, flat: Boolean = false, cover: Float = 0f, hard: Float = 0f,
    ) {
        if (count == MOST) return
        val at = count++ * SIZE
        data[at] = x
        data[at + 1] = y
        data[at + 2] = z
        data[at + 3] = turn
        data[at + 4] = width
        data[at + 5] = length
        data[at + 6] = if (flat) 1f else 0f
        data[at + 7] = hard
        data[at + 8] = colour.r * strength
        data[at + 9] = colour.g * strength
        data[at + 10] = colour.b * strength
        data[at + 11] = cover * strength
    }

    fun draw(gl: GL20, camera: PerspectiveCamera) {
        if (count == 0) return
        gl.glEnable(GL20.GL_BLEND)
        gl.glBlendFunc(GL20.GL_ONE, GL20.GL_ONE_MINUS_SRC_ALPHA)
        gl.glDepthMask(false)
        gl.glDisable(GL20.GL_CULL_FACE)
        shader.bind()
        shader.setUniformMatrix("u_view", camera.combined)
        shader.setUniformf("u_right", right.set(camera.direction).crs(camera.up).nor())
        shader.setUniformf("u_up", camera.up)
        mesh.setInstanceData(data, 0, count * SIZE)
        mesh.render(shader, GL20.GL_TRIANGLES)
        gl.glEnable(GL20.GL_CULL_FACE)
        gl.glDepthMask(true)
        gl.glDisable(GL20.GL_BLEND)
        count = 0
    }

    override fun dispose() {
        shader.dispose()
        mesh.dispose()
    }

    private companion object {
        const val SIZE = 12
        const val MOST = 3000
    }
}
