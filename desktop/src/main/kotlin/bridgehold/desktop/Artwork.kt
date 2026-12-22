package bridgehold.desktop

import bridgehold.render.InstancedModel
import bridgehold.render.Models
import bridgehold.render.Shaders
import bridgehold.render.Theme
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.PerspectiveCamera
import com.badlogic.gdx.graphics.Pixmap
import com.badlogic.gdx.graphics.PixmapIO
import com.badlogic.gdx.math.Vector3
import java.io.File

/**
 * Draws the game's own models on a clear background, for the icon and the store pictures.
 * `./gradlew :desktop:artwork` writes them to build/artwork, then run `python3 tools/make_store_art.py`.
 */
fun main() {
    runRobot(1600, 1600, "build/artwork") {
        val solid = Shaders.solid()
        val boss = InstancedModel(Models.boss(), 1).apply { add(0f, 0f, turn = -0.32f, tint = Theme.HARBOUR.bossTint, phase = 0.9f) }
        val soldiers = InstancedModel(Models.soldier(), 20).apply {
            for (i in 0 until 9) add((i % 5 - 2) * 0.62f + (i / 5) * 0.31f, (i / 5) * 0.8f, turn = 2.75f, phase = i * 1.3f)
        }
        val mech = InstancedModel(Models.mech(), 1).apply { add(0f, 0f, turn = 2.6f, phase = 0.6f) }
        picture("boss", solid, boss, from = Vector3(0.1f, 3.3f, 7.2f), to = Vector3(0f, 2.62f, 0f), wide = 28f)
        picture("boss-full", solid, boss, from = Vector3(0f, 3.4f, 9.5f), to = Vector3(0f, 2.1f, 0f), wide = 30f)
        picture("soldiers", solid, soldiers, from = Vector3(0f, 1.9f, 5f), to = Vector3(0f, 0.6f, 0f), wide = 36f)
        picture("mech", solid, mech, from = Vector3(0f, 2.3f, 6.5f), to = Vector3(0f, 1.2f, 0f), wide = 28f)
    }
}

private fun picture(name: String, solid: com.badlogic.gdx.graphics.glutils.ShaderProgram, model: InstancedModel, from: Vector3, to: Vector3, wide: Float) {
    val size = Gdx.graphics.width.toFloat()
    val camera = PerspectiveCamera(wide, size, size).apply {
        position.set(from)
        lookAt(to)
        near = 0.5f
        update()
    }
    val gl = Gdx.gl
    gl.glClearColor(0f, 0f, 0f, 0f)
    gl.glClear(GL20.GL_COLOR_BUFFER_BIT or GL20.GL_DEPTH_BUFFER_BIT)
    gl.glEnable(GL20.GL_DEPTH_TEST)
    gl.glEnable(GL20.GL_CULL_FACE)
    solid.bind()
    solid.setUniformMatrix("u_view", camera.combined)
    solid.setUniformf("u_light", Vector3(0.5f, -0.9f, -0.75f).nor())
    solid.setUniformf("u_sun", 1f, 0.95f, 0.85f)
    solid.setUniformf("u_sky", 0.62f, 0.74f, 0.92f)
    solid.setUniformf("u_ground", 0.5f, 0.42f, 0.46f)
    solid.setUniformf("u_shadow", 0f)
    solid.setUniformf("u_fog", 0f, 0f, 0f)
    solid.setUniformf("u_eye", camera.position)
    model.upload()
    model.draw(solid)
    val shot = Pixmap.createFromFrameBuffer(0, 0, Gdx.graphics.backBufferWidth, Gdx.graphics.backBufferHeight)
    PixmapIO.writePNG(Gdx.files.absolute(File("build/artwork/$name.png").absolutePath), shot, 6, true)
    shot.dispose()
}
