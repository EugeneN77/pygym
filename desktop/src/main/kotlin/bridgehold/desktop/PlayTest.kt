package bridgehold.desktop

import bridgehold.rules.ParkedPlayer
import bridgehold.rules.Result
import bridgehold.rules.SensiblePlayer
import bridgehold.ui.MapScreen
import bridgehold.ui.PlayScreen
import bridgehold.ui.SettingsScreen
import com.badlogic.gdx.Gdx
import kotlin.random.Random

/**
 * Walks through the whole app and checks it. Three parts, which can run side by side: `first` (a new
 * player), `later` (losing, retrying, finishing the game) and `wild` (random tapping).
 *
 * `./gradlew :desktop:playTest --args="<part> <width>x<height> <folder>"`
 */
fun main(args: Array<String>) {
    val (part, size, folder) = args
    val (width, height) = size.split('x').map { it.toInt() }
    val script = mapOf("first" to Robot::firstSession, "later" to Robot::laterSession, "wild" to Robot::wildTapping).getValue(part)
    runRobot(width, height, folder) {
        script(this)
        check(Gdx.gl.glGetError() == 0) { "the graphics driver reported an error" }
        game.dispose()
        println("Play test '$part' passed at $size")
    }
}

private fun Robot.firstSession() {
    start()
    photo("1-map-new")
    check(game.screen is MapScreen)

    tap("1")
    check(playing.battle.spec.number == 1)
    wait(2f)
    photo("2-level1-start")
    check(playing.battle.squad.u == 0f) { "the squad moved without a drag" }

    // A second finger must not steer.
    touch(true, 200f, 300f)
    drag(260f)
    val steered = playing.battle.targetU
    check(steered > 0f)
    touch(true, 500f, 300f, pointer = 1)
    drag(20f, pointer = 1)
    check(playing.battle.targetU == steered) { "a second finger moved the squad" }
    touch(false, 20f, 300f, pointer = 1)
    touch(false, 260f, 300f)

    // Pausing in every way stops the clock.
    val battle = playing.battle
    for ((how, act) in listOf<Pair<String, () -> Unit>>("button" to { tap("Pause") }, "back" to { back() }, "leaving the app" to { game.pause(); game.resume() })) {
        act()
        check(playing.paused) { "$how did not pause" }
        val at = battle.seconds
        wait(1f)
        check(battle.seconds == at) { "time passed while paused by $how" }
        if (how == "button") photo("3-paused")
        if (how == "back") back() else tap("RESUME")
        check(!playing.paused && game.screen is PlayScreen)
    }

    // A frozen phone must not fast-forward the level.
    val before = battle.seconds
    frame(8f)
    check(battle.seconds - before < 0.1f) { "a long frame skipped ahead" }

    play(SensiblePlayer())
    check(battle.result == Result.WON)
    wait(0.3f)
    photo("4-level1-just-won")
    wait(3f)
    photo("5-level1-won")
    check(game.progress.unlocked == 2 && game.progress.stars(1) == battle.stars)
    tap("NEXT LEVEL")
    check(playing.battle.spec.number == 2)
    back()
    tap("MAP")
    check(game.screen is MapScreen)

    tap("Settings")
    check(game.screen is SettingsScreen)
    photo("6-settings")
    tap("Sound: on")
    tap("Vibration: on")
    check(!game.progress.sound && !game.progress.vibration && !game.sounds.enabled)
    back()
    check(game.screen is MapScreen)

    // Closing and reopening the app keeps everything.
    game.dispose()
    start()
    check(game.progress.unlocked == 2 && !game.progress.sound && !game.progress.vibration)
}

private fun Robot.laterSession() {
    // Losing on purpose, then trying again.
    start(won = 12, stars = { 1 + it % 3 })
    photo("7-map-later")
    tap("PLAY LEVEL 13")
    play(ParkedPlayer(-1.4f))
    check(playing.battle.result == Result.LOST)
    wait(3f)
    photo("8-lost")
    val lost = playing.battle
    tap("RETRY")
    check(playing.battle !== lost && playing.battle.spec.number == 13 && playing.battle.result == Result.PLAYING)
    check(game.progress.unlocked == 13)
    game.dispose()

    // The last level leads back to the map.
    start(won = 29)
    tap("30")
    play(SensiblePlayer())
    check(playing.battle.result == Result.WON) { "level 30 was lost" }
    wait(3f)
    photo("9-game-finished")
    tap("MAP")
    check(game.progress.unlocked == 30 && game.progress.stars(30) > 0)
}

/** Several fingers tapping, dragging and lifting at random must never crash the app. */
private fun Robot.wildTapping() {
    start(won = 24)
    val width = game.frame.width
    val height = game.frame.height
    val random = Random(4)
    repeat(6000) {
        val pointer = random.nextInt(3)
        when (random.nextInt(12)) {
            0, 1 -> touch(true, random.nextFloat() * width, random.nextFloat() * height, pointer)
            2, 3 -> touch(false, random.nextFloat() * width, random.nextFloat() * height, pointer)
            4, 5 -> drag(random.nextFloat() * width, pointer)
            6 -> if (random.nextInt(20) == 0 && game.screen !is MapScreen) back()
            7 -> if (random.nextInt(40) == 0) game.pause()
            8 -> if (random.nextInt(60) == 0) game.resize(width.toInt(), height.toInt() - random.nextInt(200))
        }
        frame(random.nextFloat() * 0.03f, drawn = it % 12 == 0)
    }
}
