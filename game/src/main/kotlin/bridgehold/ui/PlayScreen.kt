package bridgehold.ui

import bridgehold.BattleClock
import bridgehold.BridgeholdGame
import bridgehold.DragControl
import bridgehold.render.Theme
import bridgehold.rules.Battle
import bridgehold.rules.Bridge
import bridgehold.rules.EventKind
import bridgehold.rules.LevelSpec
import bridgehold.rules.Levels
import bridgehold.rules.Result
import kotlin.math.min
import kotlin.math.sin

/** A level being played, with its pause, win and lose windows. */
class PlayScreen(game: BridgeholdGame, private val level: LevelSpec) : Screen(game) {
    val battle = Battle(level)
    private val theme = Theme.forLevel(level.number)
    private val clock = BattleClock()
    private val drag = DragControl()
    private lateinit var hud: HudLayout
    private var window: PanelLayout? = null
    var paused = false
        private set

    /** Seconds since the level was won or lost. */
    private var sinceEnd = 0f
    private var hasDragged = false
    private var lastBuzz = -1f
    private val teachDragging = level.number == 1 && game.progress.stars(1) == 0
    private val hint = level.hint.takeIf { game.progress.stars(level.number) == 0 }.orEmpty()

    private val ended get() = battle.result != Result.PLAYING

    override fun resize() {
        hud = HudLayout(game.frame)
        drag.reach = game.world.camera.worldPerPixel * DRAG_BOOST
        arrange()
    }

    /** Decides which window and buttons are showing. */
    private fun arrange() {
        val again = "RETRY" to { game.play(level.number) }
        val map = "MAP" to { game.openMap() }
        val choices = when {
            ended && sinceEnd < WINDOW_AFTER -> null
            battle.result == Result.LOST -> listOf(again, map)
            battle.result == Result.WON && level.number < Levels.all.size -> listOf("NEXT LEVEL" to { game.play(level.number + 1) }, again, map)
            battle.result == Result.WON -> listOf(map, again)
            paused -> listOf("RESUME" to { resumeLevel() }, again, map)
            else -> null
        }
        if (choices == null) {
            window = null
            buttons = if (ended) emptyList() else listOf(Button(hud.pause, "Pause", Palette.GREY, Icon.PAUSE) { pauseLevel() })
            return
        }
        val extra = when (battle.result) { Result.WON -> 128f; Result.LOST -> 64f; Result.PLAYING -> 0f }
        val layout = PanelLayout(game.frame, choices.size, extra)
        window = layout
        buttons = choices.mapIndexed { i, (label, action) -> Button(layout.buttons[i], label, if (i == 0) Palette.GREEN else Palette.BLUE, action = action) }
    }

    private fun pauseLevel() {
        if (ended || paused) return
        paused = true
        drag.release()
        arrange()
    }

    private fun resumeLevel() {
        paused = false
        arrange()
    }

    override fun back() = when {
        ended -> game.openMap()
        paused -> resumeLevel()
        else -> pauseLevel()
    }

    override fun pause() {
        super.pause()
        pauseLevel()
    }

    // ------------------------------------------------------------ touch

    override fun touchDown(pointer: Int, x: Float, y: Float) {
        super.touchDown(pointer, x, y)
        if (!paused && !ended && buttons.none { it.box.contains(x, y) }) drag.down(pointer, x, battle.squad.u)
    }

    override fun touchMoved(pointer: Int, x: Float, y: Float) {
        if (paused) return
        val u = drag.moved(pointer, x) ?: return
        battle.targetU = u
        hasDragged = true
    }

    override fun touchUp(pointer: Int, x: Float, y: Float) {
        drag.up(pointer)
        super.touchUp(pointer, x, y)
    }

    override fun touchCancelled(pointer: Int) {
        drag.up(pointer)
        super.touchCancelled(pointer)
    }

    // ------------------------------------------------------------ playing

    override fun draw(seconds: Float) {
        val shown = if (paused) 0f else min(seconds, LONGEST_FRAME)
        game.world.render(battle, theme, shown, if (paused || ended) 0f else clock.ahead)
        val ui = game.ui
        ui.begin(game.frame.width, game.frame.height)
        val hurt = game.world.effects.hurt
        if (hurt > 0f) ui.edges(game.frame.width, game.frame.height, Palette.RED, hurt * 0.5f)
        drawHud()
        if (window != null) drawWindow()
        ui.end()
    }

    override fun update(seconds: Float) {
        if (paused) return
        game.world.effects.update(min(seconds, LONGEST_FRAME))
        if (ended) {
            val before = sinceEnd
            sinceEnd += seconds
            if (before < WINDOW_AFTER && sinceEnd >= WINDOW_AFTER) arrange()
            return
        }
        repeat(clock.advance(seconds)) {
            battle.step()
            game.world.effects.onEvents(battle.events)
            game.sounds.onEvents(battle.events, game.now)
            buzz()
        }
        if (ended) finish()
    }

    private fun finish() {
        drag.release()
        if (battle.result == Result.WON) {
            game.progress.won(level.number, battle.stars)
            game.save()
        }
        arrange()
    }

    private fun buzz() {
        val events = battle.events
        var strength = 0
        for (i in 0 until events.size) {
            strength = maxOf(
                strength,
                when (events.kind[i]) {
                    EventKind.SOLDIER_LOST -> 18
                    EventKind.ICE_BROKEN, EventKind.WON -> 45
                    EventKind.BOSS_SWING, EventKind.BOSS_DIED -> 60
                    EventKind.LOST -> 120
                    else -> 0
                },
            )
        }
        if (strength == 0 || (strength < 40 && game.now - lastBuzz < 0.15f)) return
        lastBuzz = game.now
        game.buzz(strength)
    }

    // ------------------------------------------------------------ drawing

    private fun drawHud() {
        val ui = game.ui
        val unit = game.frame.unit
        for (button in buttons) if (button.icon != null) ui.button(button, unit, isPressed(button))
        val boss = battle.boss
        if (boss != null && boss.alive && boss.depth < Bridge.FAR_DEPTH) {
            ui.bar(hud.bar, unit, boss.shownHealth / boss.fullHealth.toFloat(), Palette.RED)
            ui.text("BOSS  ${boss.shownHealth}", hud.bar.centreX, hud.bar.centreY, 11 * unit)
        } else {
            ui.bar(hud.bar, unit, battle.progress, Palette.GREEN)
            ui.text("LEVEL ${level.number}", hud.bar.centreX, hud.bar.centreY, 11 * unit)
        }
        if (battle.squad.count > 0) {
            val at = game.world.onScreen(Bridge.worldX(battle.squad.u, 0f), 1.75f, game.world.squadFront)
            val label = battle.squad.count.toString()
            val half = (13f + 6.2f * label.length) * unit
            val x = at.x.coerceIn(half + 4 * unit, game.frame.width - half - 4 * unit)
            ui.rounded(Box(x - half, at.y - 13 * unit, 2 * half, 26 * unit), 13 * unit, Palette.NAVY, 0.8f)
            ui.text(label, x, at.y, 14 * unit)
        }
        if (window == null && !ended) drawTeaching()
    }

    private fun drawTeaching() {
        val ui = game.ui
        val unit = game.frame.unit
        if (hint.isNotEmpty() && battle.seconds < HINT_SECONDS) {
            ui.opacity = min(1f, min(battle.seconds, HINT_SECONDS - battle.seconds) * 4f)
            ui.window(hud.hint, unit, alpha = 0.92f)
            ui.paragraph(hint, Box(hud.hint.x + 14 * unit, hud.hint.y + 8 * unit, hud.hint.width - 28 * unit, hud.hint.height - 16 * unit), 14 * unit)
            ui.opacity = 1f
        }
        if (teachDragging && !hasDragged) {
            val x = game.frame.width / 2 + sin(game.now * 2.6f) * 90 * unit
            ui.hand(x, game.frame.bottom + 62 * unit, 58 * unit)
        }
    }

    private fun drawWindow() {
        val layout = window ?: return
        val ui = game.ui
        val unit = game.frame.unit
        ui.opacity = if (ended) min(1f, (sinceEnd - WINDOW_AFTER) * 5f).coerceAtLeast(0f) else 1f
        ui.rect(0f, 0f, game.frame.width, game.frame.height, Palette.NAVY, 0.55f)
        ui.window(layout.panel, unit)
        val title = when (battle.result) {
            Result.PLAYING -> "PAUSED"
            Result.LOST -> "OVERRUN!"
            Result.WON -> if (level.number == Levels.all.size) "EVERY BRIDGE HELD!" else "BRIDGE HELD!"
        }
        ui.text(title, layout.title.centreX, layout.title.centreY, 25 * unit, outlined = true, most = layout.title.width)
        val content = layout.content
        if (battle.result == Result.WON) {
            for (star in 0 until 3) {
                // One star after another lands with a small bounce.
                val since = ((sinceEnd - WINDOW_AFTER - 0.25f - star * 0.3f) * 4f).coerceIn(0f, 1f)
                val earned = star < battle.stars && since > 0f
                val size = if (earned) 58f + 34f * (1f - since) else 58f
                ui.star(content.centreX + (star - 1) * 70 * unit, content.top - (if (star == 1) 36 else 44) * unit, size * unit, earned)
            }
            ui.text("${battle.squad.count} soldiers left", content.centreX, content.y + 40 * unit, 15 * unit, most = content.width)
            val goal = when (battle.stars) { 1 -> "2 stars: ${level.twoStars} soldiers"; 2 -> "3 stars: ${level.threeStars} soldiers"; else -> "" }
            if (goal.isNotEmpty()) ui.text(goal, content.centreX, content.y + 17 * unit, 11 * unit, Palette.SOFT, content.width)
        } else if (battle.result == Result.LOST) {
            ui.text("${(battle.progress * 100).toInt()}% of level ${level.number} beaten", content.centreX, content.y + 42 * unit, 15 * unit, most = content.width)
            ui.text("Grow first, then hold the middle.", content.centreX, content.y + 18 * unit, 11 * unit, Palette.SOFT, content.width)
        }
        for (button in buttons) ui.button(button, unit, isPressed(button))
        ui.opacity = 1f
    }

    private companion object {
        /** Seconds between the last blow and the window, to enjoy the moment. */
        const val WINDOW_AFTER = 1.4f
        const val HINT_SECONDS = 6f

        /** Effects and drawing get the same limit as the rules, so nothing leaps after a hitch. */
        const val LONGEST_FRAME = 4 * Battle.STEP

        /** The squad moves a little further than the finger, so a thumb can cover the whole bridge. */
        const val DRAG_BOOST = 1.25f
    }
}
