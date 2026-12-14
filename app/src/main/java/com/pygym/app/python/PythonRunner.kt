package com.pygym.app.python

import android.content.Context
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import com.pygym.app.data.AppJson
import com.pygym.app.data.RunResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File

/** Runs learner code with the embedded CPython interpreter (Chaquopy), fully offline. */
object PythonRunner {
    private val mutex = Mutex()

    private fun ensureStarted(context: Context) {
        if (!Python.isStarted()) Python.start(AndroidPlatform(context.applicationContext))
    }

    /** Starts the interpreter in the background so the first Run is fast. */
    suspend fun warmUp(context: Context) = withContext(Dispatchers.Default) {
        mutex.withLock {
            ensureStarted(context)
            Python.getInstance().getModule("pygym_runner")
        }
    }

    suspend fun run(context: Context, code: String, stdin: String = "", check: String = ""): RunResult =
        withContext(Dispatchers.Default) {
            mutex.withLock {
                try {
                    ensureStarted(context)
                    val workDir = File(context.filesDir, "sandbox").absolutePath
                    val json = Python.getInstance().getModule("pygym_runner")
                        .callAttr("run", code, stdin, check, workDir).toString()
                    AppJson.decodeFromString(RunResult.serializer(), json)
                } catch (t: Throwable) {
                    RunResult(error = "Interpreter error: ${t.message}")
                }
            }
        }
}
