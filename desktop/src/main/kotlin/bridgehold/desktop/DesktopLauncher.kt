package bridgehold.desktop

import bridgehold.BridgeholdGame
import com.badlogic.gdx.Files.FileType
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration.GLEmulation

fun windowConfig(width: Int, height: Int) = Lwjgl3ApplicationConfiguration().apply {
    setTitle("Bridgehold")
    setWindowedMode(width, height)
    setOpenGLEmulation(GLEmulation.GL30, 3, 3)
    setBackBufferConfig(8, 8, 8, 8, 24, 8, 0)
}

/** Settings for the scripted tools: no sound card, and saved data that starts empty and stays out of the way. */
fun robotConfig(width: Int, height: Int) = windowConfig(width, height).apply {
    disableAudio(true)
    useVsync(false)
    setForegroundFPS(0)
    val folder = java.nio.file.Files.createTempDirectory("bridgehold").toString()
    setPreferencesConfig(folder, FileType.Absolute)
}

/** Plays the game in a window, with the mouse as the finger. */
fun main() {
    Lwjgl3Application(BridgeholdGame(), windowConfig(480, 960))
}
