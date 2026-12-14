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

data class RunResult(val output: String, val ok: Boolean)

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

    suspend fun run(code: String, stdin: String = ""): RunResult = lock.withLock {
        val target = connect() ?: return RunResult("Could not start the Python engine. Please try again.", false)
        val answer = CompletableDeferred<Bundle>().also { pending = it }
        val msg = Message.obtain(null, PythonService.MSG_RUN).apply {
            data = Bundle().apply {
                putString(PythonService.KEY_CODE, code)
                putString(PythonService.KEY_STDIN, stdin)
            }
            replyTo = replies
        }
        runCatching { target.send(msg) }.onFailure { reset(); return RunResult("The Python engine stopped. Tap Run again.", false) }

        // Python enforces TIME_LIMIT itself; this is the hard backstop (e.g. one long C-level call).
        val bundle = withTimeoutOrNull(((TIME_LIMIT_SECONDS + HARD_LIMIT_GRACE) * 1000).toLong()) { answer.await() }
        pending = null
        if (bundle == null) {
            killService()
            return RunResult(
                "⏱ Stopped: your program didn't finish within ${(TIME_LIMIT_SECONDS + HARD_LIMIT_GRACE).toInt()} seconds, " +
                    "so the Python engine was restarted.", false,
            )
        }
        RunResult(bundle.getString(PythonService.KEY_OUTPUT).orEmpty(), bundle.getBoolean(PythonService.KEY_OK))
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
