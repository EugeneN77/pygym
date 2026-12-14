package com.pygym.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

data class RunResult(val output: String, val ok: Boolean)

/** Executes learner code with the on-device Python interpreter (Chaquopy). */
class PythonRunner(private val context: Context) {
    private val lock = Mutex()  // the interpreter's stdout redirection is global: one run at a time

    suspend fun run(code: String, stdin: String = ""): RunResult = lock.withLock {
        withContext(Dispatchers.Default) {
            try {
                val py = python()
                val result = py.getModule("runner").callAttr("run", code, stdin, TIME_LIMIT_SECONDS).asList()
                RunResult(result[0].toString(), result[1].toBoolean())
            } catch (t: Throwable) {
                RunResult("Could not start Python: ${t.message}", false)
            }
        }
    }

    private fun python(): com.chaquo.python.Python {
        if (!com.chaquo.python.Python.isStarted()) {
            com.chaquo.python.Python.start(com.chaquo.python.android.AndroidPlatform(context.applicationContext))
        }
        return com.chaquo.python.Python.getInstance()
    }

    companion object {
        const val TIME_LIMIT_SECONDS = 10.0
    }
}
