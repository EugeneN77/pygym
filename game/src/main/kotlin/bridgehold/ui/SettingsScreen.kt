package bridgehold.ui

import bridgehold.BridgeholdGame
import bridgehold.render.Theme
import bridgehold.rules.Battle
import bridgehold.rules.Levels

class SettingsScreen(game: BridgeholdGame) : Screen(game) {
    private val scene = Battle(Levels.all[game.progress.unlocked - 1])
    private lateinit var layout: SettingsLayout

    override fun resize() {
        layout = SettingsLayout(game.frame)
        val progress = game.progress
        buttons = listOf(
            toggle(layout.sound, "Sound", progress.sound) { progress.sound = !progress.sound },
            toggle(layout.vibration, "Vibration", progress.vibration) { progress.vibration = !progress.vibration },
            Button(layout.back, "BACK") { back() },
        )
    }

    private fun toggle(box: Box, name: String, on: Boolean, change: () -> Unit) =
        Button(box, if (on) "$name: on" else "$name: off", if (on) Palette.GREEN else Palette.GREY) {
            change()
            game.save()
            game.buzz(25)
            resize()
        }

    override fun back() = game.openMap()

    override fun draw(seconds: Float) {
        game.world.render(scene, Theme.forLevel(scene.spec.number), seconds)
        val ui = game.ui
        val unit = game.frame.unit
        ui.begin(game.frame.width, game.frame.height)
        ui.rect(0f, 0f, game.frame.width, game.frame.height, Palette.NAVY, 0.75f)
        ui.text("SETTINGS", layout.title.centreX, layout.title.centreY, 28 * unit, outlined = true)
        for (button in buttons) ui.button(button, unit, isPressed(button))
        ui.paragraph(NOTES, layout.notes, 10.5f * unit, Palette.SOFT)
        ui.end()
    }

    private companion object {
        const val NOTES = "PRIVACY\nBridgehold collects nothing about you. It has no ads and never goes online. " +
            "Your progress is saved on this phone, and in your own Android backup if you use one.\n\n" +
            "CREDITS\nFont: Lilita One by Juan Montoreano, SIL Open Font License 1.1.\n" +
            "Made with libGDX and Kotlin, Apache License 2.0.\nThe licences are included in the app."
    }
}
