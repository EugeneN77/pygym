package bridgehold.desktop

import bridgehold.BridgeholdGame
import bridgehold.Progress
import bridgehold.rules.Bridge
import bridgehold.rules.Player
import bridgehold.rules.Result
import bridgehold.ui.PlayScreen
import com.badlogic.gdx.ApplicationAdapter
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.Input
import com.badlogic.gdx.graphics.Pixmap
import com.badlogic.gdx.graphics.PixmapIO
import java.io.File

/** Uses the real app the way a person does: only through touches, the back button and time. */
class Robot(private val folder: File) {
    lateinit var game: BridgeholdGame
        private set
    private var fingerX = 0f
    val playing get() = game.screen as PlayScreen

    /** Starts the app, as if [won] levels had been won before with [stars] stars each. */
    fun start(won: Int? = null, stars: (Int) -> Int = { 3 }) {
        if (won != null) {
            val progress = Progress()
            for (level in 1..won) progress.won(level, stars(level))
            Gdx.app.getPreferences("bridgehold").putString("progress", progress.save()).flush()
        }
        game = BridgeholdGame()
        game.create()
        game.resize(Gdx.graphics.width, Gdx.graphics.height)
        wait(0.1f)
    }

    /** Lets time pass. Only the last moment is drawn, because drawing is slow without a graphics card. */
    fun wait(seconds: Float) {
        val frames = (seconds * 60).toInt()
        repeat(frames) { frame(1 / 60f, drawn = frames - it <= 30) }
    }

    fun frame(seconds: Float, drawn: Boolean = true) {
        game.update(seconds)
        if (drawn) game.draw(seconds)
    }

    fun touch(down: Boolean, x: Float, y: Float, pointer: Int = 0) {
        val screenY = (game.frame.height - y).toInt()
        if (down) Gdx.input.inputProcessor.touchDown(x.toInt(), screenY, pointer, 0)
        else Gdx.input.inputProcessor.touchUp(x.toInt(), screenY, pointer, 0)
    }

    fun drag(x: Float, pointer: Int = 0) = Gdx.input.inputProcessor.touchDragged(x.toInt(), 300, pointer)

    fun tap(label: String) {
        val box = checkNotNull(game.screen.buttonNamed(label)) { "no button '$label' on ${game.screen::class.simpleName}" }.box
        touch(true, box.centreX, box.centreY)
        wait(0.05f)
        touch(false, box.centreX, box.centreY)
        wait(0.05f)
    }

    fun back() {
        Gdx.input.inputProcessor.keyDown(Input.Keys.BACK)
        wait(0.05f)
    }

    /** Plays the open level with one finger until it ends or [until] seconds have passed. */
    fun play(player: Player, until: Float = 500f) {
        val battle = playing.battle
        fingerX = game.frame.width / 2
        touch(true, fingerX, game.frame.height * 0.2f)
        while (battle.result == Result.PLAYING && battle.seconds < until) {
            val wrong = Bridge.worldX(player.targetU(battle), 0f) - Bridge.worldX(battle.targetU, 0f)
            fingerX += 0.8f * wrong / game.world.camera.worldPerPixel
            drag(fingerX)
            frame(1 / 60f, drawn = until - battle.seconds < 1.2f)
        }
        touch(false, fingerX, game.frame.height * 0.2f)
    }

    /** Saves what is on screen. Rows come from the graphics chip bottom first. */
    fun photo(name: String) {
        game.draw(0f)
        val picture = Pixmap.createFromFrameBuffer(0, 0, Gdx.graphics.backBufferWidth, Gdx.graphics.backBufferHeight)
        for (i in 3 until picture.pixels.capacity() step 4) picture.pixels.put(i, -1)
        PixmapIO.writePNG(Gdx.files.absolute(File(folder, "$name.png").absolutePath), picture, 6, true)
        picture.dispose()
    }
}

/** Runs [script] once inside a window and reports failure through the exit code. */
fun runRobot(width: Int, height: Int, folder: String, script: Robot.() -> Unit) {
    var failure: Throwable? = null
    val app = object : ApplicationAdapter() {
        override fun create() {
            try {
                Robot(File(folder).apply { mkdirs() }).script()
            } catch (problem: Throwable) {
                failure = problem
            }
            Gdx.app.exit()
        }
    }
    com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application(app, robotConfig(width, height))
    failure?.let { throw it }
}
