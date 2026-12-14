package com.pygym.app.data

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.Process
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

data class RunResult(val output: String, val ok: Boolean)

data class TestResult(val label: String, val passed: Boolean, val detail: String)

data class GradeResult(val output: String, val passed: Boolean, val tests: List<TestResult>) {
    val passedCount get() = tests.count { it.passed }
}

/** Sends learner code to [PythonService] (separate process) and enforces a hard time limit. */
class PythonRunner(context: Context) {
    private val app = context.applicationContext
    private val lock = Mutex()
    private var service: Messenger? = null
    private var connection: ServiceConnection? = null
    private var servicePid = 0
    private var pending: CompletableDeferred<Bundle>? = null

    private val replies = Messenger(object : Handler(Looper.getMainLooper()) {
        override fun handleMessage(msg: Message) {
            servicePid = msg.data.getInt(PythonService.KEY_PID, servicePid)
            pending?.complete(Bundle(msg.data))
        }
    })

    suspend fun run(code: String, stdin: String = ""): RunResult {
        val bundle = request(PythonService.MSG_RUN, Bundle().apply {
            putString(PythonService.KEY_CODE, code)
            putString(PythonService.KEY_STDIN, stdin)
        })
        return bundle.fold(
            { RunResult(it.getString(PythonService.KEY_OUTPUT).orEmpty(), it.getBoolean(PythonService.KEY_OK)) },
            { RunResult(it.message.orEmpty(), false) },
        )
    }

    /** Runs [code] and then the challenge's hidden tests against it, in the sandboxed process. */
    suspend fun grade(code: String, testsJson: String, labels: List<String>): GradeResult {
        val failed = { msg: String -> GradeResult(msg, false, labels.map { TestResult(it, false, "not run") }) }
        val bundle = request(PythonService.MSG_GRADE, Bundle().apply {
            putString(PythonService.KEY_CODE, code)
            putString(PythonService.KEY_TESTS, testsJson)
        })
        return bundle.fold({ b ->
            val raw = b.getString(PythonService.KEY_OUTPUT).orEmpty()
            if (b.containsKey(PythonService.KEY_OK)) return@fold failed(raw) // crash message from onServiceDisconnected
            runCatching {
                val json = JSONObject(raw)
                val arr = json.getJSONArray("results")
                GradeResult(
                    json.getString("output"), json.getBoolean("ok"),
                    (0 until arr.length()).map { i ->
                        arr.getJSONObject(i).let { TestResult(it.getString("label"), it.getBoolean("passed"), it.optString("detail")) }
                    },
                )
            }.getOrElse { failed("The Python engine could not grade this code. Please try again.") }
        }, { failed(it.message.orEmpty()) })
    }

    private suspend fun request(what: Int, payload: Bundle): Result<Bundle> = lock.withLock {
        val target = connect() ?: return Result.failure(IllegalStateException("Could not start the Python engine. Please try again."))
        val answer = CompletableDeferred<Bundle>().also { pending = it }
        val msg = Message.obtain(null, what).apply { data = payload; replyTo = replies }
        runCatching { target.send(msg) }.onFailure {
            reset(); return Result.failure(IllegalStateException("The Python engine stopped. Tap Run again."))
        }

        // Python enforces TIME_LIMIT itself; this is the hard backstop (e.g. one long C-level call).
        val bundle = withTimeoutOrNull(((TIME_LIMIT_SECONDS + HARD_LIMIT_GRACE) * 1000).toLong()) { answer.await() }
        pending = null
        if (bundle == null) {
            killService()
            return Result.failure(IllegalStateException(
                "⏱ Stopped: your program didn't finish within ${(TIME_LIMIT_SECONDS + HARD_LIMIT_GRACE).toInt()} seconds, " +
                    "so the Python engine was restarted."))
        }
        Result.success(bundle)
    }

    private suspend fun connect(): Messenger? {
        service?.let { return it }
        val ready = CompletableDeferred<Messenger?>()
        val conn = object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName, binder: IBinder) {
                service = Messenger(binder); ready.complete(service)
            }
            override fun onServiceDisconnected(name: ComponentName) {
                // Process died (crash / out of memory): fail the current run and reconnect next time.
                service = null
                pending?.complete(Bundle().apply {
                    putString(PythonService.KEY_OUTPUT, "The Python engine crashed (often from using too much memory) and was restarted.")
                    putBoolean(PythonService.KEY_OK, false)
                })
            }
            override fun onBindingDied(name: ComponentName) = reset()
        }
        val bound = runCatching {
            app.bindService(Intent(app, PythonService::class.java), conn, Context.BIND_AUTO_CREATE)
        }.getOrDefault(false)
        if (!bound) return null
        connection = conn
        return withTimeoutOrNull(15_000) { ready.await() }
    }

    private fun killService() {
        val pid = servicePid
        reset()
        if (pid != 0 && pid != Process.myPid()) Process.killProcess(pid)
    }

    private fun reset() {
        connection?.let { runCatching { app.unbindService(it) } }
        connection = null
        service = null
    }

    companion object {
        const val TIME_LIMIT_SECONDS = 10.0
        private const val HARD_LIMIT_GRACE = 5.0
    }
}
