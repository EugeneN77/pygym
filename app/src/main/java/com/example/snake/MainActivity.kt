package com.example.snake

import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.KeyEvent
import android.view.WindowInsets
import android.widget.LinearLayout
import android.widget.LinearLayout.LayoutParams

class MainActivity : Activity() {

    private lateinit var gameView: GameView
    private val prefs by lazy { getSharedPreferences("snake", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        gameView = GameView(this).apply {
            highScore = prefs.getInt(KEY_HI, 0)
            onGameOver = { score ->
                buzz()
                if (score > highScore) {
                    highScore = score
                    prefs.edit().putInt(KEY_HI, score).apply()
                }
            }
        }
        val keypad = KeypadView(this).apply {
            onKey = { dir -> if (dir == null) gameView.primaryAction() else gameView.turn(dir) }
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(BODY)
            addView(gameView, LayoutParams(LayoutParams.MATCH_PARENT, 0, 3f))
            addView(keypad, LayoutParams(LayoutParams.MATCH_PARENT, 0, 2f))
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
    }

    override fun onPause() {
        super.onPause()
        gameView.pause()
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
                if (event.repeatCount == 0) gameView.primaryAction()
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
        const val BODY = 0xFF22262A.toInt()
    }
}
