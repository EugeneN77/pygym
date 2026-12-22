package bridgehold.ui

import bridgehold.render.Shaders
import bridgehold.render.rgb
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.Texture
import com.badlogic.gdx.graphics.g2d.BitmapFont
import com.badlogic.gdx.graphics.g2d.GlyphLayout
import com.badlogic.gdx.graphics.g2d.SpriteBatch
import com.badlogic.gdx.graphics.g2d.TextureRegion
import com.badlogic.gdx.utils.Align
import com.badlogic.gdx.utils.Disposable
import kotlin.math.min

class Button(val box: Box, val label: String, val colour: Color = Palette.BLUE, val icon: Icon? = null, val action: () -> Unit)

enum class Icon { PAUSE, GEAR }

object Palette {
    val WHITE = rgb(0xFFFFFF)
    val SOFT = rgb(0xC9D3F2)
    val NAVY = rgb(0x1C2348)
    val PANEL = rgb(0x2B3568)
    val BLUE = rgb(0x2F8CF0)
    val GREEN = rgb(0x35B95C)
    val ORANGE = rgb(0xFF9326)
    val RED = rgb(0xE8463B)
    val GREY = rgb(0x5A6490)
    val GOLD = rgb(0xFFC93C)
}

/** Draws flat things: buttons, text, bars and pictures. Positions are in pixels, y upwards. */
class Ui : Disposable {
    private val shader = Shaders.sprites()
    private val batch = SpriteBatch(1000, shader)
    private val panel = picture("panel.png")
    private val star = picture("star.png")
    private val gear = picture("gear.png")
    private val lock = picture("lock.png")
    private val hand = picture("hand.png")

    /** Big outlined letters, also used for the numbers in the world. */
    val numbers = font("numbers")
    private val plain = font("text")
    private val measured = GlyphLayout()
    private val tint = Color()

    /** Multiplies the opacity of everything drawn, for fading things in and out. */
    var opacity = 1f

    private fun picture(file: String) = Texture(Gdx.files.internal(file), true).apply {
        setFilter(Texture.TextureFilter.MipMapLinearLinear, Texture.TextureFilter.Linear)
    }

    private fun font(name: String) =
        BitmapFont(Gdx.files.internal("$name.fnt"), TextureRegion(picture("$name.png"))).apply { setUseIntegerPositions(false) }

    fun begin(width: Float, height: Float) {
        Gdx.gl.glDisable(GL20.GL_DEPTH_TEST)
        Gdx.gl.glDisable(GL20.GL_CULL_FACE)
        batch.projectionMatrix.setToOrtho2D(0f, 0f, width, height)
        opacity = 1f
        batch.begin()
    }

    fun end() = batch.end()

    private fun paint(colour: Color, alpha: Float = 1f) {
        batch.color = tint.set(colour.r, colour.g, colour.b, colour.a * alpha * opacity)
    }

    fun rect(x: Float, y: Float, width: Float, height: Float, colour: Color, alpha: Float = 1f) {
        paint(colour, alpha)
        batch.draw(panel, x, y, width, height, 40, 40, 16, 16, false, false)
    }

    /** A rectangle with round corners. */
    fun rounded(box: Box, radius: Float, colour: Color, alpha: Float = 1f, lift: Float = 0f) {
        paint(colour, alpha)
        val r = min(radius, min(box.width, box.height) / 2)
        val y = box.y + lift
        for (row in 0..2) for (column in 0..2) {
            val x0 = if (column == 0) 0f else if (column == 1) r else box.width - r
            val y0 = if (row == 0) 0f else if (row == 1) r else box.height - r
            val w = if (column == 1) box.width - 2 * r else r
            val h = if (row == 1) box.height - 2 * r else r
            if (w <= 0f || h <= 0f) continue
            batch.draw(
                panel, box.x + x0, y + y0, w, h,
                CUTS[column], CUTS[2 - row], CUTS[column + 1] - CUTS[column], CUTS[3 - row] - CUTS[2 - row], false, false,
            )
        }
    }

    /** A dark window with a light edge. */
    fun window(box: Box, unit: Float, colour: Color = Palette.PANEL, alpha: Float = 1f) {
        rounded(Box(box.x - 3 * unit, box.y - 6 * unit, box.width + 6 * unit, box.height + 9 * unit), 24 * unit, Palette.NAVY, 0.85f * alpha)
        rounded(box, 21 * unit, colour, alpha)
    }

    fun button(button: Button, unit: Float, pressed: Boolean, letters: Float = 19f) {
        val box = button.box
        val lip = 4f * unit
        val body = Box(box.x, box.y + lip, box.width, box.height - lip)
        val sink = if (pressed) -lip * 0.8f else 0f
        val radius = 16 * unit
        tintDark.set(button.colour).mul(0.55f, 0.55f, 0.6f, 1f)
        rounded(Box(box.x, box.y, box.width, box.height - lip), radius, tintDark)
        rounded(body, radius, button.colour, lift = sink)
        rounded(Box(body.x + 3 * unit, body.y + body.height * 0.5f, body.width - 6 * unit, body.height * 0.5f - 3 * unit), radius * 0.8f, Palette.WHITE, 0.14f, sink)
        val y = body.centreY + sink
        when (button.icon) {
            Icon.PAUSE -> for (side in listOf(-1f, 1f)) {
                val bar = Box(body.centreX + side * 7.5f * unit - 4 * unit, y - 11 * unit, 8 * unit, 22 * unit)
                rounded(bar, 3 * unit, Palette.WHITE)
            }
            Icon.GEAR -> picture(gear, body.centreX, y, 34 * unit, Palette.WHITE)
            null -> text(button.label, body.centreX, y, letters * unit, most = body.width - 16 * unit)
        }
    }

    private val tintDark = Color()

    private fun picture(texture: Texture, x: Float, y: Float, size: Float, colour: Color, alpha: Float = 1f) {
        paint(colour, alpha)
        batch.draw(texture, x - size / 2, y - size / 2, size, size)
    }

    fun star(x: Float, y: Float, size: Float, earned: Boolean) {
        picture(star, x, y, size * 1.22f, Palette.NAVY)
        picture(star, x, y, size, if (earned) Palette.GOLD else Palette.GREY)
    }

    fun lock(x: Float, y: Float, size: Float) = picture(lock, x, y, size, Palette.SOFT, 0.6f)

    fun hand(x: Float, y: Float, size: Float) = picture(hand, x, y, size, Palette.WHITE)

    /** Text centred on a point. [size] is the height of a capital letter. It shrinks to fit [most] pixels. */
    fun text(
        text: String, x: Float, y: Float, size: Float, colour: Color = Palette.WHITE, most: Float = Float.MAX_VALUE,
        outlined: Boolean = false, align: Int = Align.center,
    ) {
        val font = if (outlined) numbers else plain
        font.data.setScale(size / font.capHeight * font.data.scaleY)
        measured.setText(font, text)
        if (measured.width > most) font.data.setScale(font.data.scaleY * most / measured.width)
        font.color = tint.set(colour.r, colour.g, colour.b, colour.a * opacity)
        font.draw(batch, text, x, y + font.capHeight / 2, 0f, align, false)
        font.data.setScale(1f)
    }

    /** Text broken into lines to fit [box], centred up and down. Returns its height. */
    fun paragraph(text: String, box: Box, size: Float, colour: Color = Palette.WHITE, align: Int = Align.center): Float {
        plain.data.setScale(size / plain.capHeight * plain.data.scaleY)
        measured.setText(plain, text, colour, box.width, align, true)
        if (measured.height > box.height) {
            plain.data.setScale(plain.data.scaleY * box.height / measured.height)
            measured.setText(plain, text, colour, box.width, align, true)
        }
        plain.color = tint.set(colour.r, colour.g, colour.b, colour.a * opacity)
        plain.draw(batch, text, box.x, box.centreY + measured.height / 2, box.width, align, true)
        plain.data.setScale(1f)
        return measured.height
    }

    fun bar(box: Box, unit: Float, fraction: Float, colour: Color) {
        rounded(Box(box.x - 3 * unit, box.y - 3 * unit, box.width + 6 * unit, box.height + 6 * unit), box.height, Palette.NAVY, 0.9f)
        rounded(box, box.height / 2, Palette.GREY)
        val filled = box.width * fraction.coerceIn(0f, 1f)
        if (filled > 1f) rounded(Box(box.x, box.y, maxOf(filled, box.height), box.height), box.height / 2, colour)
    }

    /** Colours the edges of the screen, strongest at the border. */
    fun edges(width: Float, height: Float, colour: Color, strength: Float) {
        batch.flush()
        val strong = tint.set(colour.r, colour.g, colour.b, strength).toFloatBits()
        val none = tint.set(colour.r, colour.g, colour.b, 0f).toFloatBits()
        val w = width * 0.22f
        val h = height * 0.12f
        fade(0f, 0f, strong, 0f, height, strong, w, height, none, w, 0f, none)
        fade(width, 0f, strong, width, height, strong, width - w, height, none, width - w, 0f, none)
        fade(0f, 0f, strong, width, 0f, strong, width, h, none, 0f, h, none)
        fade(0f, height, strong, width, height, strong, width, height - h, none, 0f, height - h, none)
    }

    private val corners = FloatArray(20)

    private fun fade(
        x0: Float, y0: Float, c0: Float, x1: Float, y1: Float, c1: Float, x2: Float, y2: Float, c2: Float, x3: Float, y3: Float, c3: Float,
    ) {
        for (i in 0..3) {
            corners[i * 5] = when (i) { 0 -> x0; 1 -> x1; 2 -> x2; else -> x3 }
            corners[i * 5 + 1] = when (i) { 0 -> y0; 1 -> y1; 2 -> y2; else -> y3 }
            corners[i * 5 + 2] = when (i) { 0 -> c0; 1 -> c1; 2 -> c2; else -> c3 }
            corners[i * 5 + 3] = 0.5f
            corners[i * 5 + 4] = 0.5f
        }
        batch.draw(panel, corners, 0, corners.size)
    }

    override fun dispose() {
        batch.dispose()
        shader.dispose()
        for (texture in listOf(panel, star, gear, lock, hand, numbers.region.texture, plain.region.texture)) texture.dispose()
    }

    private companion object {
        /** Where panel.png is cut into corners, edges and middle. */
        val CUTS = intArrayOf(0, 40, 56, 96)
    }
}
