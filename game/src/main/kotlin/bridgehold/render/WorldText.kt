package bridgehold.render

import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.Mesh
import com.badlogic.gdx.graphics.PerspectiveCamera
import com.badlogic.gdx.graphics.VertexAttribute
import com.badlogic.gdx.graphics.VertexAttributes.Usage
import com.badlogic.gdx.graphics.g2d.BitmapFont
import com.badlogic.gdx.utils.Disposable

/** Writes numbers onto things in the world: cards, gates and ice. */
class WorldText(private val font: BitmapFont) : Disposable {
    /** Turns a position in the text, sideways and up from its centre, into a place in the world. */
    fun interface Surface {
        fun place(across: Float, up: Float, out: FloatArray)
    }

    private val shader = Shaders.text()
    private val mesh = Mesh(
        false, MOST * 4, MOST * 6,
        VertexAttribute(Usage.Position, 3, "a_position"),
        VertexAttribute(Usage.ColorPacked, 4, "a_color"),
        VertexAttribute(Usage.TextureCoordinates, 2, "a_texCoord0"),
    )
    private val data = FloatArray(MOST * 4 * SIZE)
    private val point = FloatArray(3)
    private var glyphs = 0

    init {
        mesh.setIndices(
            ShortArray(MOST * 6) { (it / 6 * 4 + intArrayOf(0, 1, 2, 0, 2, 3)[it % 6]).toShort() },
        )
    }

    /** Adds text whose digits are about [height] tall, centred on the middle of [surface]. */
    fun add(text: CharSequence, height: Float, colour: Color, surface: Surface) {
        val letters = font.data
        val scale = height / DIGIT_HEIGHT
        var width = 0f
        for (char in text) width += letters.getGlyph(char)?.xadvance ?: 0
        val packed = colour.toFloatBits()
        var pen = -width / 2
        for (char in text) {
            val glyph = letters.getGlyph(char) ?: continue
            if (glyphs == MOST) return
            val left = (pen + glyph.xoffset) * scale
            val right = left + glyph.width * scale
            // libGDX stores yoffset as the bottom edge, counted downwards from the top of the line.
            val low = (glyph.yoffset + DIGIT_MIDDLE) * scale
            val high = low + glyph.height * scale
            val at = glyphs++ * 4 * SIZE
            corner(at, left, low, packed, glyph.u, glyph.v, surface)
            corner(at + SIZE, right, low, packed, glyph.u2, glyph.v, surface)
            corner(at + 2 * SIZE, right, high, packed, glyph.u2, glyph.v2, surface)
            corner(at + 3 * SIZE, left, high, packed, glyph.u, glyph.v2, surface)
            pen += glyph.xadvance
        }
    }

    private fun corner(at: Int, across: Float, up: Float, colour: Float, u: Float, v: Float, surface: Surface) {
        surface.place(across, up, point)
        data[at] = point[0]
        data[at + 1] = point[1]
        data[at + 2] = point[2]
        data[at + 3] = colour
        data[at + 4] = u
        data[at + 5] = v
    }

    fun draw(gl: GL20, camera: PerspectiveCamera) {
        if (glyphs == 0) return
        gl.glEnable(GL20.GL_BLEND)
        gl.glBlendFunc(GL20.GL_SRC_ALPHA, GL20.GL_ONE_MINUS_SRC_ALPHA)
        gl.glDepthMask(false)
        gl.glDisable(GL20.GL_CULL_FACE)
        font.region.texture.bind(0)
        shader.bind()
        shader.setUniformi("u_texture", 0)
        shader.setUniformMatrix("u_view", camera.combined)
        mesh.setVertices(data, 0, glyphs * 4 * SIZE)
        mesh.render(shader, GL20.GL_TRIANGLES, 0, glyphs * 6)
        gl.glEnable(GL20.GL_CULL_FACE)
        gl.glDepthMask(true)
        gl.glDisable(GL20.GL_BLEND)
        glyphs = 0
    }

    override fun dispose() {
        shader.dispose()
        mesh.dispose()
    }

    private companion object {
        const val SIZE = 6
        const val MOST = 400

        /** Height of a digit in the font, and the middle of the digits below the line's top. */
        const val DIGIT_HEIGHT = 62f
        const val DIGIT_MIDDLE = 40f
    }
}
