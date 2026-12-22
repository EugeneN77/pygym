package bridgehold

import bridgehold.audio.Sounds
import bridgehold.audio.Speaker
import bridgehold.render.WorldRenderer
import bridgehold.rules.Levels
import bridgehold.ui.Frame
import bridgehold.ui.HudLayout
import bridgehold.ui.MapScreen
import bridgehold.ui.PlayScreen
import bridgehold.ui.Screen
import bridgehold.ui.SettingsScreen
import bridgehold.ui.Ui
import com.badlogic.gdx.ApplicationListener
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.Input
import com.badlogic.gdx.InputAdapter

/** The whole app: owns what the screens share and passes on touches, time and the back button. */
class BridgeholdGame : ApplicationListener {
    lateinit var ui: Ui
        private set
    lateinit var world: WorldRenderer
        private set
    lateinit var sounds: Sounds
        private set
    lateinit var progress: Progress
        private set
    lateinit var screen: Screen
        private set
    var frame = Frame(1f, 1f)
        private set

    /** Seconds since the app started. */
    var now = 0f
        private set
    private lateinit var speaker: Speaker
    private val governor = FrameGovernor()

    override fun create() {
        progress = Progress.load(store().getString(SAVE, null))
        ui = Ui()
        world = WorldRenderer(ui.numbers)
        speaker = Speaker()
        sounds = Sounds(speaker::play)
        sounds.enabled = progress.sound
        screen = MapScreen(this)
        Gdx.input.setCatchKey(Input.Keys.BACK, true)
        Gdx.input.inputProcessor = Touches()
    }

    private fun store() = Gdx.app.getPreferences("bridgehold")

    fun save() {
        store().putString(SAVE, progress.save()).flush()
        sounds.enabled = progress.sound
    }

    fun buzz(milliseconds: Int) {
        if (progress.vibration) Gdx.input.vibrate(milliseconds)
    }

    fun openMap() = show(MapScreen(this))

    fun openSettings() = show(SettingsScreen(this))

    fun play(level: Int) = show(PlayScreen(this, Levels.all[level - 1]))

    private fun show(next: Screen) {
        screen = next
        next.resize()
    }

    override fun resize(width: Int, height: Int) {
        if (width == 0 || height == 0) return
        frame = Frame(width.toFloat(), height.toFloat(), Gdx.graphics.safeInsetTop.toFloat(), Gdx.graphics.safeInsetBottom.toFloat())
        world.resize(width, height, clear = height - HudLayout(frame).bar.y)
        screen.resize()
    }

    override fun render() {
        val seconds = Gdx.graphics.deltaTime
        governor.frame(seconds)
        world.detail = governor.detail
        update(seconds)
        draw(seconds)
    }

    fun update(seconds: Float) {
        now += seconds
        screen.update(seconds)
    }

    fun draw(seconds: Float) = screen.draw(seconds)

    override fun pause() = screen.pause()

    override fun resume() = Unit

    override fun dispose() {
        ui.dispose()
        world.dispose()
        speaker.dispose()
    }

    private inner class Touches : InputAdapter() {
        private fun up(y: Int) = frame.height - y

        override fun touchDown(x: Int, y: Int, pointer: Int, button: Int): Boolean {
            screen.touchDown(pointer, x.toFloat(), up(y))
            return true
        }

        override fun touchDragged(x: Int, y: Int, pointer: Int): Boolean {
            screen.touchMoved(pointer, x.toFloat(), up(y))
            return true
        }

        override fun touchUp(x: Int, y: Int, pointer: Int, button: Int): Boolean {
            screen.touchUp(pointer, x.toFloat(), up(y))
            return true
        }

        override fun touchCancelled(x: Int, y: Int, pointer: Int, button: Int): Boolean {
            screen.touchCancelled(pointer)
            return true
        }

        override fun keyDown(key: Int): Boolean {
            if (key != Input.Keys.BACK && key != Input.Keys.ESCAPE) return false
            screen.back()
            return true
        }
    }

    private companion object {
        const val SAVE = "progress"
    }
}
