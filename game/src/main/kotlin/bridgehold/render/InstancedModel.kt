package bridgehold.render

import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.Mesh
import com.badlogic.gdx.graphics.VertexAttribute
import com.badlogic.gdx.graphics.VertexAttributes.Usage
import com.badlogic.gdx.graphics.glutils.ShaderProgram
import com.badlogic.gdx.utils.Disposable

/** One model drawn many times with a single draw call. */
class InstancedModel(model: ModelData, private val most: Int) : Disposable {
    private val mesh = Mesh(
        true, model.vertices.size / MeshKit.VERTEX, model.indices.size,
        VertexAttribute(Usage.Position, 3, "a_position"),
        VertexAttribute(Usage.Normal, 3, "a_normal"),
        VertexAttribute(Usage.ColorPacked, 4, "a_color"),
        VertexAttribute(Usage.Generic, 2, "a_limb"),
    )
    private val data = FloatArray(most * SIZE)
    var count = 0
        private set

    init {
        mesh.setVertices(model.vertices)
        mesh.setIndices(model.indices)
        mesh.enableInstancedRendering(
            false, most,
            VertexAttribute(Usage.Generic, 4, "i_place"),
            VertexAttribute(Usage.Generic, 4, "i_look"),
            VertexAttribute(Usage.Generic, 4, "i_tint"),
        )
    }

    fun clear() {
        count = 0
    }

    fun add(
        x: Float, z: Float, turn: Float = 0f, size: Float = 1f, phase: Float = 0f, flash: Float = 0f,
        height: Float = 0f, lean: Float = 0f, tint: Color = Color.WHITE, opacity: Float = 1f,
    ) {
        if (count == most) return
        val at = count++ * SIZE
        data[at] = x
        data[at + 1] = z
        data[at + 2] = turn
        data[at + 3] = size
        data[at + 4] = phase
        data[at + 5] = flash
        data[at + 6] = height
        data[at + 7] = lean
        data[at + 8] = tint.r
        data[at + 9] = tint.g
        data[at + 10] = tint.b
        data[at + 11] = opacity
    }

    /** Sends the added figures to the graphics chip. Call once per frame, before [draw]. */
    fun upload() {
        if (count > 0) mesh.setInstanceData(data, 0, count * SIZE)
    }

    fun draw(shader: ShaderProgram) {
        if (count > 0) mesh.render(shader, GL20.GL_TRIANGLES)
    }

    override fun dispose() = mesh.dispose()

    private companion object {
        const val SIZE = 12
    }
}
