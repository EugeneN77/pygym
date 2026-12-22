package bridgehold.desktop

import bridgehold.render.Theme
import bridgehold.render.WorldRenderer
import bridgehold.rules.Battle
import bridgehold.rules.Levels
import bridgehold.rules.Result
import bridgehold.rules.SensiblePlayer
import com.badlogic.gdx.ApplicationAdapter
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration
import com.badlogic.gdx.graphics.PixmapIO
import com.badlogic.gdx.graphics.Pixmap
import com.badlogic.gdx.graphics.g2d.BitmapFont

fun windowConfig(width: Int, height: Int) = Lwjgl3ApplicationConfiguration().apply {
    setTitle("Bridgehold")
    setWindowedMode(width, height)
    setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30, 3, 3)
    setBackBufferConfig(8, 8, 8, 8, 24, 8, 0)
    disableAudio(true)
}

/** Saves what is on screen. Rows come from the graphics chip bottom first. */
fun saveScreen(file: String) {
    val picture = Pixmap.createFromFrameBuffer(0, 0, Gdx.graphics.backBufferWidth, Gdx.graphics.backBufferHeight)
    PixmapIO.writePNG(Gdx.files.absolute(file), picture, 3, true)
    picture.dispose()
}

/** `./gradlew :desktop:screenshots --args="<level> <second,second,...> <width>x<height> <folder>"` */
fun main(args: Array<String>) {
    val level = args[0].toInt()
    val moments = args[1].split(',').map { it.toFloat() }
    val (width, height) = args[2].split('x').map { it.toInt() }
    val folder = java.io.File(args[3]).absolutePath
    Lwjgl3Application(
        object : ApplicationAdapter() {
            private lateinit var renderer: WorldRenderer

            override fun create() {
                renderer = WorldRenderer(BitmapFont(Gdx.files.internal("numbers.fnt")))
                renderer.resize(width, height)
                val battle = Battle(Levels.all[level - 1])
                val player = SensiblePlayer()
                for (moment in moments) {
                    while (battle.seconds < moment && battle.result == Result.PLAYING) {
                        battle.targetU = player.targetU(battle)
                        battle.step()
                        // Only the last moment needs drawing, for things that move smoothly.
                        if (moment - battle.seconds < 1.5f) {
                            renderer.effects.onEvents(battle.events)
                            renderer.render(battle, Theme.forLevel(level), Battle.STEP)
                        }
                    }
                    renderer.render(battle, Theme.forLevel(level), 0f)
                    saveScreen("$folder/level$level-${moment.toInt()}s.png")
                }
                Gdx.app.exit()
            }
        },
        windowConfig(width, height),
    )
}
