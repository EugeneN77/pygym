package com.pygym.app.python

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

enum class RunStatus { STARTING, RUNNING, WAITING_INPUT, FINISHED, FAILED, STOPPED }

/**
 * One execution of a program. Output is collected on the Python thread and published to Compose
 * state at most every [PUBLISH_MS] milliseconds so that chatty programs can't flood the UI.
 */
class RunSession(val owner: String) {
    var status by mutableStateOf(RunStatus.STARTING)
        internal set
    var output by mutableStateOf(AnnotatedString(""))
        private set
    /** Plain stdout text (used to check challenge answers). */
    var stdout by mutableStateOf("")
        private set
    var inputPrompt by mutableStateOf("")
        internal set
    var elapsedMs by mutableStateOf(0L)
        internal set

    val isActive get() = status == RunStatus.STARTING || status == RunStatus.RUNNING || status == RunStatus.WAITING_INPUT

    internal val inputs = LinkedBlockingQueue<String>()
    internal val stopRequested = AtomicBoolean(false)

    private val lock = Any()
    private val segments = ArrayList<Pair<StringBuilder, Boolean>>()
    private val plainOut = StringBuilder()
    private var length = 0
    private var dirty = false
    private var truncated = false
    private val main = Handler(Looper.getMainLooper())
    private val publisher = Runnable { publish() }

    internal fun append(text: String, isError: Boolean) {
        synchronized(lock) {
            val last = segments.lastOrNull()
            if (last != null && last.second == isError) last.first.append(text) else segments.add(StringBuilder(text) to isError)
            length += text.length
            if (!isError) {
                plainOut.append(text)
                if (plainOut.length > MAX_CHARS) plainOut.delete(0, plainOut.length - MAX_CHARS)
            }
            while (length > MAX_CHARS && segments.size > 0) {
                val first = segments[0].first
                val excess = length - MAX_CHARS
                if (first.length <= excess) { segments.removeAt(0); length -= first.length }
                else { first.delete(0, excess); length -= excess }
                truncated = true
            }
            if (!dirty) {
                dirty = true
                main.postDelayed(publisher, PUBLISH_MS)
            }
        }
    }

    internal fun flushNow() {
        main.removeCallbacks(publisher)
        main.post(publisher)
    }

    private fun publish() {
        val text: AnnotatedString
        val out: String
        synchronized(lock) {
            dirty = false
            text = buildAnnotatedString {
                if (truncated) withStyle(SpanStyle(color = TRUNCATED_COLOR)) { append("… (earlier output trimmed)\n") }
                segments.forEach { (sb, err) -> if (err) withStyle(SpanStyle(color = ERROR_COLOR)) { append(sb) } else append(sb) }
            }
            out = plainOut.toString()
        }
        output = text
        stdout = out
    }

    companion object {
        const val PUBLISH_MS = 60L
        const val MAX_CHARS = 120_000
        val ERROR_COLOR = androidx.compose.ui.graphics.Color(0xFFFF7B72)
        val TRUNCATED_COLOR = androidx.compose.ui.graphics.Color(0xFF8B949E)
    }
}

/**
 * Runs learner code on an embedded CPython (Chaquopy) on a single background thread.
 * Only one program runs at a time; starting a new one stops the previous one.
 */
object PythonRunner {
    private val executor = Executors.newSingleThreadExecutor { r -> Thread(r, "python-runner").apply { isDaemon = true } }
    private val control = Executors.newSingleThreadExecutor { r -> Thread(r, "python-control").apply { isDaemon = true } }
    private val main by lazy { Handler(Looper.getMainLooper()) }

    @Volatile private var appContext: Context? = null
    @Volatile private var ready = false

    /** The most recent session (running or finished); observed by the UI. */
    var current by mutableStateOf<RunSession?>(null)
        private set

    var startupError by mutableStateOf<String?>(null)
        private set

    /** Starts the interpreter in the background so the first Run is fast. Safe to call repeatedly. */
    fun warmUp(context: Context) {
        appContext = context.applicationContext
        executor.execute { ensureStarted() }
    }

    private fun ensureStarted(): Boolean {
        if (ready) return true
        return try {
            if (!Python.isStarted()) Python.start(AndroidPlatform(appContext!!))
            Python.getInstance().getModule("pygym_runner")
            ready = true
            true
        } catch (t: Throwable) {
            main.post { startupError = t.message ?: t.toString() }
            false
        }
    }

    fun run(context: Context, owner: String, code: String, workdir: File, filename: String = "main.py"): RunSession {
        appContext = context.applicationContext
        current?.let { if (it.isActive) stop() }
        val session = RunSession(owner)
        current = session
        executor.execute { execute(session, code, workdir, filename) }
        return session
    }

    private fun execute(session: RunSession, code: String, workdir: File, filename: String) {
        if (session.stopRequested.get()) { setStatus(session, RunStatus.STOPPED); return }
        if (!ready && !ensureStarted()) {
            session.append("Could not start Python: ${startupError ?: "unknown error"}\n", true)
            session.flushNow()
            setStatus(session, RunStatus.FAILED)
            return
        }
        setStatus(session, RunStatus.RUNNING)
        val started = System.nanoTime()
        val ok = try {
            val bridge = ConsoleBridge(session) { prompt ->
                main.post { session.inputPrompt = prompt; session.status = RunStatus.WAITING_INPUT }
            }
            Python.getInstance().getModule("pygym_runner")
                .callAttr("run", code, bridge, workdir.absolutePath, filename)
                .toBoolean()
        } catch (t: Throwable) {
            session.append("Internal error: ${t.message}\n", true)
            false
        }
        val elapsed = (System.nanoTime() - started) / 1_000_000
        session.flushNow()
        main.post {
            session.elapsedMs = elapsed
            session.status = when {
                session.stopRequested.get() -> RunStatus.STOPPED
                ok -> RunStatus.FINISHED
                else -> RunStatus.FAILED
            }
        }
    }

    private fun setStatus(session: RunSession, status: RunStatus) = main.post { session.status = status }

    /** Sends a line typed by the user to a program waiting in input(). */
    fun sendInput(line: String) {
        val s = current ?: return
        if (s.status != RunStatus.WAITING_INPUT) return
        s.append(line + "\n", false)
        s.status = RunStatus.RUNNING
        s.inputs.offer(line)
    }

    fun stop() {
        val s = current ?: return
        if (!s.isActive) return
        s.stopRequested.set(true)
        if (!ready) return
        control.execute {
            try { Python.getInstance().getModule("pygym_runner").callAttr("stop") } catch (_: Throwable) { }
        }
    }

    /** Same normalisation as pygym_runner.check: ignore trailing whitespace on lines and at the end. */
    fun outputMatches(output: String, expected: String): Boolean {
        fun norm(s: String) = s.trim().lines().joinToString("\n") { it.trimEnd() }
        return expected.isNotBlank() && norm(output) == norm(expected)
    }
}

/** Object handed to Python: its method names match what pygym_runner calls. */
class ConsoleBridge(private val session: RunSession, private val onWaiting: (String) -> Unit) {
    @Suppress("unused") // called from Python
    fun write(text: String, isError: Boolean) = session.append(text, isError)

    @Suppress("unused") // called from Python; returning null tells Python to stop
    fun readLine(prompt: String): String? {
        session.flushNow()
        onWaiting(prompt)
        while (!session.stopRequested.get()) {
            val line = session.inputs.poll(100, TimeUnit.MILLISECONDS)
            if (line != null) return line
        }
        return null
    }
}
