package com.pygym.app.data

import android.app.Service
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Message
import android.os.Messenger
import android.os.Process
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform

/**
 * Runs learner code in a separate, non-exported process (":python").
 * If learner code crashes, exhausts memory or hangs, only this process is affected,
 * and the app can kill it without losing any state.
 */
class PythonService : Service() {
    private lateinit var thread: HandlerThread
    private lateinit var messenger: Messenger

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("python-runner").apply { start() }
        messenger = Messenger(object : Handler(thread.looper) {
            override fun handleMessage(msg: Message) {
                val reply = Message.obtain(null, msg.what)
                reply.data = Bundle().apply { putInt(KEY_PID, Process.myPid()) }
                when (msg.what) {
                    MSG_RUN -> {
                        val (output, ok) = execute(
                            msg.data.getString(KEY_CODE).orEmpty(),
                            msg.data.getString(KEY_STDIN).orEmpty(),
                        )
                        reply.data.putString(KEY_OUTPUT, output)
                        reply.data.putBoolean(KEY_OK, ok)
                    }
                    MSG_GRADE -> reply.data.putString(
                        KEY_OUTPUT,
                        grade(msg.data.getString(KEY_CODE).orEmpty(), msg.data.getString(KEY_TESTS) ?: "[]"),
                    )
                }
                reply.arg1 = msg.arg1
                runCatching { msg.replyTo?.send(reply) }
            }
        })
    }

    private fun execute(code: String, stdin: String): Pair<String, Boolean> = try {
        if (!Python.isStarted()) Python.start(AndroidPlatform(applicationContext))
        val workdir = cacheDir.resolve("playground").apply { mkdirs() }.absolutePath
        val result = Python.getInstance().getModule("runner")
            .callAttr("run", code, stdin, PythonRunner.TIME_LIMIT_SECONDS, workdir).asList()
        result[0].toString() to result[1].toBoolean()
    } catch (t: Throwable) {
        "Python error: ${t.message}" to false
    }

    /** Returns the grader's JSON report (see runner.grade), or null-equivalent on engine failure. */
    private fun grade(code: String, tests: String): String = try {
        if (!Python.isStarted()) Python.start(AndroidPlatform(applicationContext))
        val workdir = cacheDir.resolve("playground").apply { mkdirs() }.absolutePath
        Python.getInstance().getModule("runner")
            .callAttr("grade", code, tests, PythonRunner.TIME_LIMIT_SECONDS, workdir).toString()
    } catch (t: Throwable) {
        ""
    }

    override fun onBind(intent: Intent): IBinder = messenger.binder

    override fun onDestroy() {
        thread.quitSafely()
        super.onDestroy()
    }

    companion object {
        const val MSG_PING = 1
        const val MSG_RUN = 2
        const val MSG_GRADE = 3
        const val KEY_TESTS = "tests"
        const val KEY_CODE = "code"
        const val KEY_STDIN = "stdin"
        const val KEY_OUTPUT = "output"
        const val KEY_OK = "ok"
        const val KEY_PID = "pid"
    }
}
