package bridgehold.ui

import bridgehold.BridgeholdGame

/** One screen of the app. A button acts when the finger that pressed it lifts while still on it. */
abstract class Screen(protected val game: BridgeholdGame) {
    protected var buttons = emptyList<Button>()
        set(value) {
            field = value
            pressed = null
        }
    private var pressed: Button? = null
    private var presser = -1

    /** Lets time pass. */
    open fun update(seconds: Float) = Unit

    /** Shows the screen. [seconds] have passed since it was last shown. */
    abstract fun draw(seconds: Float)

    /** Called when the screen opens and whenever its size changes. */
    abstract fun resize()

    abstract fun back()

    /** The app is going to the background. */
    open fun pause() {
        pressed = null
    }

    open fun touchDown(pointer: Int, x: Float, y: Float) {
        if (pressed != null) return
        pressed = buttons.firstOrNull { it.box.contains(x, y) }
        presser = pointer
    }

    open fun touchMoved(pointer: Int, x: Float, y: Float) = Unit

    open fun touchUp(pointer: Int, x: Float, y: Float) {
        val button = pressed ?: return
        if (pointer != presser) return
        pressed = null
        if (button.box.contains(x, y)) {
            game.sounds.click()
            button.action()
        }
    }

    open fun touchCancelled(pointer: Int) {
        if (pointer == presser) pressed = null
    }

    protected fun isPressed(button: Button) = button === pressed

    /** For the play-test tool: finds a button by its label. */
    fun buttonNamed(label: String) = buttons.firstOrNull { it.label == label }
}
