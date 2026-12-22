package bridgehold.ui

import bridgehold.BridgeholdGame
import bridgehold.render.Theme
import bridgehold.rules.Battle
import bridgehold.rules.Levels
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.utils.Align
import kotlin.math.sin

/** All levels with their stars. The next one glows. */
class MapScreen(game: BridgeholdGame) : Screen(game) {
    private val next = game.progress.unlocked
    private val scene = Battle(Levels.all[next - 1])
    private lateinit var layout: MapLayout

    override fun resize() {
        layout = MapLayout(game.frame)
        val levels = (1..next).map { level ->
            val colour = if (level == next) Palette.GREEN else Palette.BLUE
            Button(layout.levels[level - 1], "$level", colour) { game.play(level) }
        }
        buttons = levels + Button(layout.play, "PLAY LEVEL $next", Palette.GREEN) { game.play(next) } +
            Button(layout.settings, "Settings", Palette.GREY, Icon.GEAR) { game.openSettings() }
    }

    /** Nothing above the map, so back leaves the app. */
    override fun back() = Gdx.app.exit()

    override fun draw(seconds: Float) {
        game.world.render(scene, Theme.forLevel(next), seconds)
        val ui = game.ui
        val unit = game.frame.unit
        ui.begin(game.frame.width, game.frame.height)
        ui.rect(0f, 0f, game.frame.width, game.frame.height, Palette.NAVY, 0.45f)
        ui.text("BRIDGEHOLD", layout.title.x, layout.title.centreY + 8 * unit, 27 * unit, outlined = true, most = layout.title.width, align = Align.left)
        ui.star(layout.title.x + 10 * unit, layout.title.y + 7 * unit, 17 * unit, true)
        ui.text("${game.progress.totalStars} / ${Levels.all.size * 3}", layout.title.x + 25 * unit, layout.title.y + 7 * unit, 11 * unit, align = Align.left)
        for ((i, theme) in Theme.entries.withIndex()) {
            ui.window(layout.panels[i], unit, theme.shallow, 0.8f)
            ui.text(theme.title, layout.banners[i].centreX, layout.banners[i].centreY, 12 * unit)
        }
        for (button in buttons) {
            val level = button.label.toIntOrNull()
            if (level == next) {
                val glow = (3f + 2f * sin(game.now * 4f)) * unit
                val box = button.box
                ui.rounded(Box(box.x - glow, box.y - glow, box.width + 2 * glow, box.height + 2 * glow), 18 * unit, Palette.GOLD)
            }
            if (level == null) ui.button(button, unit, isPressed(button)) else drawLevel(button, level)
        }
        for (level in next + 1..Levels.all.size) {
            val box = layout.levels[level - 1]
            ui.rounded(box, 16 * unit, Palette.NAVY, 0.6f)
            ui.lock(box.centreX, box.centreY, 24 * unit)
        }
        ui.end()
    }

    private fun drawLevel(button: Button, level: Int) {
        val unit = game.frame.unit
        val box = button.box
        game.ui.button(Button(box, "", button.colour) {}, unit, isPressed(button))
        val sink = if (isPressed(button)) -3 * unit else 0f
        game.ui.text(button.label, box.centreX, box.centreY + 9 * unit + sink, 18 * unit)
        for (star in 0 until 3) {
            game.ui.star(box.centreX + (star - 1) * 16 * unit, box.y + 15 * unit + sink, 14 * unit, star < game.progress.stars(level))
        }
    }
}
