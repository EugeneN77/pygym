package bridgehold.android

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import bridgehold.BridgeholdGame
import com.badlogic.gdx.backends.android.AndroidApplication
import com.badlogic.gdx.backends.android.AndroidApplicationConfiguration
import com.badlogic.gdx.backends.android.AndroidAudio
import com.badlogic.gdx.backends.android.AsynchronousAndroidAudio

class MainActivity : AndroidApplication() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val config = AndroidApplicationConfiguration().apply {
            useGL30 = true
            depth = 24
            stencil = 8
            numSamples = 2
            useAccelerometer = false
            useCompass = false
            useImmersiveMode = true
            renderUnderCutout = true
            useWakelock = true
        }
        val view = initializeForView(BridgeholdGame(), config)
        setContentView(view)

        // The rules run sixty times a second, so a faster screen would only cost battery.
        window.attributes = window.attributes.apply { preferredRefreshRate = 60f }

        // Dragging from the edge near the squad should steer, not go back. Android allows 200 dp for this.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            view.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
                val high = (200 * resources.displayMetrics.density).toInt()
                val low = v.height - v.height / 12
                v.systemGestureExclusionRects = listOf(Rect(0, low - high, v.width, low))
            }
        }
    }

    /** Plays sounds on their own thread, because starting one can hold up a frame on some phones. */
    override fun createAudio(context: Context, config: AndroidApplicationConfiguration): AndroidAudio =
        AsynchronousAndroidAudio(context, config)
}
