package com.pygym.spirewarden

import android.app.Activity
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.window.OnBackInvokedDispatcher
import com.pygym.spirewarden.core.Difficulty
import com.pygym.spirewarden.core.Game
import com.pygym.spirewarden.core.Host
import com.pygym.spirewarden.core.Sound

class MainActivity : Activity() {
    private lateinit var view: GameView
    private lateinit var sounds: SoundBank

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("spire_warden", MODE_PRIVATE)
        sounds = SoundBank(this)

        val host = object : Host {
            override fun playSound(sound: Sound) = sounds.play(sound)
            override fun haptic() {
                view.post { view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS) }
            }
            override fun loadHighScore(difficulty: Difficulty): Int {
                // Builds before the selector kept one best score, from the hard tuning.
                val legacy = if (difficulty == Difficulty.HARD) prefs.getInt("high_score", 0) else 0
                return prefs.getInt("high_score_${difficulty.name.lowercase()}", legacy)
            }
            override fun saveHighScore(difficulty: Difficulty, score: Int) =
                prefs.edit().putInt("high_score_${difficulty.name.lowercase()}", score).apply()
            override fun loadDifficulty(): Difficulty =
                Difficulty.entries.firstOrNull { it.name == prefs.getString("difficulty", null) } ?: Difficulty.NORMAL
            override fun saveDifficulty(difficulty: Difficulty) =
                prefs.edit().putString("difficulty", difficulty.name).apply()
            override fun loadMuted() = prefs.getBoolean("muted", false)
            override fun saveMuted(muted: Boolean) = prefs.edit().putBoolean("muted", muted).apply()
        }

        view = GameView(this, Game(host))
        setContentView(view)
        volumeControlStream = AudioManager.STREAM_MUSIC

        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) {
                if (!view.back()) finish()
            }
        }
        hideSystemBars()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        view.resume()
    }

    override fun onPause() {
        view.pause()
        super.onPause()
    }

    override fun onDestroy() {
        sounds.release()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    @Deprecated("Used below API 33; newer versions use OnBackInvokedDispatcher.")
    override fun onBackPressed() {
        if (!view.back()) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        view.handleKey(event) || super.dispatchKeyEvent(event)

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            if (Build.VERSION.SDK_INT < 35) {
                // Android 15+ is always edge-to-edge.
                @Suppress("DEPRECATION")
                window.setDecorFitsSystemWindows(false)
            }
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
        }
    }
}
