package com.example.snake

import android.app.Activity
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.LinearLayout.LayoutParams

class MainActivity : Activity() {

    private lateinit var gameView: GameView
    private lateinit var keypad: KeypadView
    private lateinit var touchpad: TouchpadView
    private lateinit var buttons: ButtonRowView
    private lateinit var settings: Settings

    private val prefs by lazy { getSharedPreferences("snake", MODE_PRIVATE) }
    private val store by lazy { SettingsStore(prefs) }
    private val beeper = Beeper()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        settings = store.load()

        gameView = GameView(this).apply {
            highScore = prefs.getInt(KEY_HI, 0)
            onGameOver = { score ->
                if (settings.vibrate) buzz()
                if (settings.sound) beeper.die()
                if (score > highScore) {
                    highScore = score
                    prefs.edit().putInt(KEY_HI, score).apply()
                }
            }
            onEat = { if (settings.sound) beeper.eat() }
            onStateChange = { refreshButtons() }
            onMenuChange = { draft -> showControls(draft.controls) }
        }
        keypad = KeypadView(this).apply {
            onKey = { dir -> if (dir == null) centreAction() else gameView.turn(dir) }
        }
        touchpad = TouchpadView(this).apply {
            onTurn = { dir -> gameView.turn(dir) }
            onTap = { centreAction() }
        }
        buttons = ButtonRowView(this).apply { onPress = ::onButton }
        val controls = FrameLayout(this).apply {
            addView(keypad, FrameLayout.LayoutParams(MATCH, MATCH))
            addView(touchpad, FrameLayout.LayoutParams(MATCH, MATCH))
        }

        val dp = resources.displayMetrics.density
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(Chrome.BODY_TOP, Chrome.BODY_BOTTOM),
            )
            addView(TopBarView(context), LayoutParams(MATCH, (36 * dp).toInt()))
            addView(gameView, LayoutParams(MATCH, 0, 3f))
            addView(buttons, LayoutParams(MATCH, (84 * dp).toInt()))
            addView(controls, LayoutParams(MATCH, 0, 2f))
        }
        // Keep content clear of status/navigation bars and display cutouts.
        root.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(i.left, i.top, i.right, i.bottom)
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(
                    insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight, insets.systemWindowInsetBottom,
                )
            }
            insets
        }
        setContentView(root)
        applySettings(settings)
        refreshButtons()
    }

    override fun onPause() {
        super.onPause()
        gameView.pause()
    }

    override fun onDestroy() {
        beeper.release()
        super.onDestroy()
    }

    @Deprecated("Back closes the settings screen first.")
    override fun onBackPressed() {
        if (gameView.menu != null) closeSettings(save = false) else super.onBackPressed()
    }

    private fun onButton(b: RowButton) {
        when (b) {
            RowButton.LEFT -> {
                settings = settings.copy(sound = !settings.sound)
                store.save(settings)
                refreshButtons()
            }
            RowButton.CENTRE -> centreAction()
            RowButton.RIGHT ->
                if (gameView.menu != null) closeSettings(save = false) else gameView.openSettings(settings)
        }
    }

    /** Centre pill, D-pad centre, touch-pad tap: DONE on the settings screen, else play/pause. */
    private fun centreAction() {
        if (gameView.menu != null) closeSettings(save = true) else gameView.primaryAction()
    }

    private fun closeSettings(save: Boolean) {
        val draft = gameView.closeSettings() ?: return
        if (save) {
            // Sound is toggled by its own button, possibly while the menu was open.
            settings = draft.copy(sound = settings.sound)
            store.save(settings)
        }
        applySettings(settings)
    }

    private fun applySettings(s: Settings) {
        gameView.game.speed = s.speed
        gameView.game.wrap = s.edges == Edges.WRAP
        showControls(s.controls)
    }

    private fun showControls(mode: ControlMode) {
        keypad.visibility = if (mode == ControlMode.DPAD) View.VISIBLE else View.GONE
        touchpad.visibility = if (mode == ControlMode.TOUCH) View.VISIBLE else View.GONE
    }

    private fun refreshButtons() {
        buttons.labels = ButtonRowView.labelsFor(gameView.game.state, gameView.menu != null, settings.sound)
    }

    /** Hardware keys: D-pad / arrows, or 2-4-6-8 and 5 like an old keypad phone. */
    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        val dir = when (keyCode) {
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_2, KeyEvent.KEYCODE_W -> Dir.UP
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_8, KeyEvent.KEYCODE_S -> Dir.DOWN
            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_4, KeyEvent.KEYCODE_A -> Dir.LEFT
            KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_6, KeyEvent.KEYCODE_D -> Dir.RIGHT
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_5, KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_SPACE -> {
                if (event.repeatCount == 0) centreAction()
                return true
            }
            else -> return super.onKeyDown(keyCode, event)
        }
        gameView.turn(dir)
        return true
    }

    private fun buzz() {
        @Suppress("DEPRECATION")
        val vibrator = getSystemService(VIBRATOR_SERVICE) as? Vibrator ?: return
        if (!vibrator.hasVibrator()) return
        if (Build.VERSION.SDK_INT >= 26) {
            vibrator.vibrate(VibrationEffect.createOneShot(200, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(200)
        }
    }

    companion object {
        private const val KEY_HI = "hi"
        private const val MATCH = LayoutParams.MATCH_PARENT
    }
}
