package dev.pygym

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume

/** Runs a serialized [Draft] payload and returns the host's JSON outcome envelope. */
interface Engine {
    fun warm()
    suspend fun run(payload: String): String
    fun stop()
    fun close()
}

/**
 * CPython (Pyodide) inside an off-screen WebView. The page is served from a
 * virtual https origin; only the nine runtime assets are reachable.
 */
class PythonEngine(context: Context) : Engine {
    private val app = context.applicationContext
    private var web: WebView? = null
    private var pageReady = CompletableDeferred<Unit>()
    private val ids = AtomicLong()

    @SuppressLint("SetJavaScriptEnabled")
    private fun view(): WebView = web ?: WebView(app).also { w ->
        web = w
        w.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            domStorageEnabled = false
            setGeolocationEnabled(false)
            setSupportMultipleWindows(false)
        }
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
                serve(request.url.toString())

            override fun onPageFinished(view: WebView, url: String) {
                if (url == PAGE) pageReady.complete(Unit)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        }
        pageReady = CompletableDeferred()
        w.loadUrl(PAGE)
    }

    private fun serve(url: String): WebResourceResponse {
        val name = url.removePrefix(ORIGIN)
        val mime = ASSETS[name] ?: return denied()
        return try {
            WebResourceResponse(mime, if (mime.startsWith("text") || mime.endsWith("json")) "utf-8" else null,
                200, "OK", mapOf("Cache-Control" to "no-store"), app.assets.open("runtime/$name"))
        } catch (e: Exception) {
            denied()
        }
    }

    private fun denied() = WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", emptyMap(),
        ByteArrayInputStream(ByteArray(0)))

    override fun warm() {
        android.os.Handler(android.os.Looper.getMainLooper()).post { view() }
    }

    override suspend fun run(payload: String): String {
        val id = "r" + ids.incrementAndGet()
        val outcome = withTimeoutOrNull(REQUEST_MS) {
            withContext(Dispatchers.Main) { view() }
            pageReady.await()
            js("gym.run(${JSONObject.quote(id)}, ${JSONObject.quote(payload)})")
            var raw = "null"
            while (raw == "null") {
                delay(POLL_MS)
                raw = js("gym.take(${JSONObject.quote(id)})")
            }
            decode(raw)
        }
        if (outcome != null) return outcome
        withContext(NonCancellable) { js("gym.stop()") }
        return JSONObject().put("status", "timeout").toString()
    }

    private suspend fun js(script: String): String = withContext(Dispatchers.Main) {
        suspendCancellableCoroutine { cont ->
            val w = web
            if (w == null) cont.resume("null") else w.evaluateJavascript(script) { cont.resume(it ?: "null") }
        }
    }

    override fun stop() {
        android.os.Handler(android.os.Looper.getMainLooper()).post { web?.evaluateJavascript("gym.stop()", null) }
    }

    override fun close() {
        android.os.Handler(android.os.Looper.getMainLooper()).post {
            web?.destroy()
            web = null
        }
    }

    companion object {
        const val ORIGIN = "https://appassets.androidplatform.net/runtime/"
        const val PAGE = ORIGIN + "index.html"
        const val POLL_MS = 80L
        const val REQUEST_MS = 38_000L
        val ASSETS = mapOf(
            "index.html" to "text/html",
            "host.js" to "text/javascript",
            "worker.js" to "text/javascript",
            "runner.py" to "text/plain",
            "pyodide.js" to "text/javascript",
            "pyodide.asm.js" to "text/javascript",
            "pyodide.asm.wasm" to "application/wasm",
            "python_stdlib.zip" to "application/zip",
            "pyodide-lock.json" to "application/json",
        )

        /** evaluateJavascript returns the JS value JSON-encoded; a string comes back quoted. */
        fun decode(raw: String): String = JSONArray("[$raw]").getString(0)
    }
}
