package com.tiltvector.pinball

import android.annotation.SuppressLint
import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Hosts the game. The WebGL app in assets/www is served from a local https origin, which ES modules
 * and saved scores need, and nothing is ever fetched from the network.
 *
 * Native side: immersive screen, haptics, cutout insets, back gesture and pausing.
 */
class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private var insetsScript = ""
    private var pageReady = false
    private var crashes = 0
    private var lastCrash = 0L

    /** Fingers on the glass. Written on the main thread, read by the page. */
    @Volatile private var fingersDown = 0

    private val vibrator: Vibrator? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION") getSystemService(Vibrator::class.java)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        createWebView()
        hideSystemBars()

        // Back pauses a running game, returns from a paused one, and closes the app from the menu.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!pageReady) return finish()
                web.evaluateJavascript("window.TV ? TV.back() : false") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun createWebView(load: Boolean = true) {
        pageReady = false
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val debuggable = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        WebView.setWebContentsDebuggingEnabled(debuggable)

        web = WebView(this).apply {
            setBackgroundColor(getColor(R.color.deck_night))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isHapticFeedbackEnabled = false
            setOnLongClickListener { true }
            setOnTouchListener { _, e ->
                fingersDown = when (e.actionMasked) {
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> 0
                    MotionEvent.ACTION_POINTER_UP -> e.pointerCount - 1
                    else -> e.pointerCount
                }
                false
            }
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true               // best scores
            settings.mediaPlaybackRequiresUserGesture = false
            settings.textZoom = 100
            settings.setSupportZoom(false)
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            addJavascriptInterface(Host(), "AndroidHost")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(request.url)

                /** Only bundled pages may load. */
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN

                /** If the renderer dies, start a fresh one, unless it keeps crashing. */
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    val now = SystemClock.elapsedRealtime()
                    if (detail.didCrash()) {
                        crashes = if (now - lastCrash < CRASH_WINDOW_MS) crashes + 1 else 1
                        lastCrash = now
                    }
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.destroy()
                    createWebView(load = crashes < MAX_CRASHES)
                    if (crashes >= MAX_CRASHES) showFailure()
                    return true
                }
            }
        }
        setContentView(web)
        ViewCompat.setOnApplyWindowInsetsListener(web) { _, insets ->
            // Bars are hidden, so only the cutout and the gesture strip matter. CSS wants density-independent pixels.
            val cut = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val gesture = insets.getInsets(WindowInsetsCompat.Type.mandatorySystemGestures())
            val d = resources.displayMetrics.density
            val bottom = maxOf(cut.bottom, minOf(gesture.bottom, (20 * d).toInt()))
            insetsScript = "window.TV&&TV.insets(${cut.top / d},${cut.right / d},${bottom / d},${cut.left / d})"
            if (pageReady) web.evaluateJavascript(insetsScript, null)
            insets
        }
        if (load) web.loadUrl("https://${WebViewAssetLoader.DEFAULT_DOMAIN}/assets/www/index.html")
        web.requestFocus()
    }

    /** Shown when this device's WebView cannot run the game at all. */
    private fun showFailure() {
        setContentView(TextView(this).apply {
            setText(R.string.webview_failed)
            setTextColor(getColor(R.color.starlight))
            setBackgroundColor(getColor(R.color.deck_night))
            textSize = 18f
            gravity = Gravity.CENTER
            val pad = (32 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
            setOnClickListener {
                crashes = 0
                web.destroy()
                createWebView()
            }
        })
    }

    private fun hideSystemBars() {
        WindowInsetsControllerCompat(window, web).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onPause() {
        web.evaluateJavascript("window.TV&&TV.pause()", null)
        web.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        web.evaluateJavascript("window.TV&&TV.resume()", null)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    /** Called from JavaScript, on a background thread. */
    private inner class Host {
        @JavascriptInterface
        fun haptic(ms: Int, amplitude: Int) {
            val v = vibrator?.takeIf { it.hasVibrator() } ?: return
            val strength = if (v.hasAmplitudeControl()) amplitude.coerceIn(1, 255) else VibrationEffect.DEFAULT_AMPLITUDE
            v.vibrate(VibrationEffect.createOneShot(ms.coerceIn(1, 600).toLong(), strength))
        }

        @JavascriptInterface
        fun fingers(): Int = fingersDown

        @JavascriptInterface
        fun ready() = runOnUiThread {
            pageReady = true
            if (insetsScript.isNotEmpty()) web.evaluateJavascript(insetsScript, null)
        }
    }

    private companion object {
        const val MAX_CRASHES = 3
        const val CRASH_WINDOW_MS = 120_000L
    }
}
