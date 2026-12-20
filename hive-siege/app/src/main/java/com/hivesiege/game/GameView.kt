package com.hivesiege.game

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Rect
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import com.hivesiege.game.engine.FixedStepper
import com.hivesiege.game.engine.Game
import com.hivesiege.game.engine.GameEvent
import com.hivesiege.game.engine.GameState

/**
 * Hosts the game: runs the update/render loop on its own thread and turns touches into
 * game input. Drag anywhere moves the ship (relative), holding a finger down fires.
 */
@SuppressLint("ViewConstructor")
class GameView(
    context: Context,
    val game: Game,
    private val sfx: Sfx?,
    private val store: HighScoreStore?,
) : SurfaceView(context), SurfaceHolder.Callback {

    @Volatile
    var paused = false
        private set

    @Volatile
    private var viewport = Viewport(1, 1)
    private val renderer = Renderer()
    private val stepper = FixedStepper()

    private var loop: Loop? = null
    private var surfaceReady = false
    private var hostResumed = false

    private var pointerId = MotionEvent.INVALID_POINTER_ID
    private var lastX = 0f

    init {
        holder.addCallback(this)
        isFocusable = true
    }

    // ---- lifecycle ------------------------------------------------------------------------------

    fun onHostResume() {
        hostResumed = true
        maybeStart()
    }

    fun onHostPause() {
        hostResumed = false
        synchronized(game) {
            game.release()
            if (game.state != GameState.TITLE && game.state != GameState.GAME_OVER) paused = true
            store?.save(game.highScore)
        }
        stopLoop()
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        surfaceReady = true
        maybeStart()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        viewport = Viewport(width, height)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        surfaceReady = false
        stopLoop()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        viewport = Viewport(w, h)
        if (Build.VERSION.SDK_INT >= 29) systemGestureExclusionRects = gestureExclusion()
    }

    /**
     * The bottom strip where the thumb drags (at most 200dp, the system's limit). Edge swipes
     * there steer the ship instead of triggering the system back gesture.
     */
    fun gestureExclusion(): List<Rect> {
        val w = viewport.widthPx
        val h = viewport.heightPx
        val maxH = (EXCLUSION_DP * resources.displayMetrics.density).toInt()
        return listOf(Rect(0, (h - maxH).coerceAtLeast(0), w, h))
    }

    /** Back pauses a game in progress instead of quitting. Returns true if it was consumed. */
    fun handleBack(): Boolean = synchronized(game) {
        val inPlay = game.state == GameState.PLAYING || game.state == GameState.DYING ||
            game.state == GameState.WAVE_CLEAR
        if (inPlay && !paused) {
            game.release()
            paused = true
            store?.save(game.highScore)
            true
        } else {
            false
        }
    }

    private fun maybeStart() {
        if (!surfaceReady || !hostResumed || loop != null) return
        loop = Loop().also { it.start() }
    }

    private fun stopLoop() {
        val l = loop ?: return
        loop = null
        l.running = false
        try {
            l.join(500)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }

    // ---- input ----------------------------------------------------------------------------------

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                pointerId = e.getPointerId(0)
                lastX = e.x
                if (paused) {
                    paused = false // this tap only resumes; it does not fire
                } else {
                    synchronized(game) { game.press() }
                }
            }
            MotionEvent.ACTION_MOVE -> {
                val i = e.findPointerIndex(pointerId)
                if (i >= 0) {
                    val x = e.getX(i)
                    val dx = x - lastX
                    lastX = x
                    if (!paused) synchronized(game) { game.moveBy(viewport.toLogicalDx(dx) * DRAG_GAIN) }
                }
            }
            MotionEvent.ACTION_POINTER_UP -> {
                // If the tracked finger lifts while another stays down, follow the other one.
                if (e.getPointerId(e.actionIndex) == pointerId) {
                    val next = if (e.actionIndex == 0) 1 else 0
                    pointerId = e.getPointerId(next)
                    lastX = e.getX(next)
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                pointerId = MotionEvent.INVALID_POINTER_ID
                synchronized(game) { game.release() }
                if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
            }
        }
        return true
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }

    // ---- loop -----------------------------------------------------------------------------------

    private inner class Loop : Thread("hive-siege-loop") {
        @Volatile
        var running = true

        override fun run() {
            var last = System.nanoTime()
            while (running) {
                val now = System.nanoTime()
                val frameDt = (now - last) / 1_000_000_000f
                last = now

                val events: List<GameEvent>
                synchronized(game) {
                    if (!paused) stepper.advance(frameDt) { game.update(it) }
                    events = game.drainEvents()
                }
                handleEvents(events)
                drawFrame()

                val spentMs = (System.nanoTime() - now) / 1_000_000
                if (spentMs < MIN_FRAME_MS) {
                    try {
                        sleep(MIN_FRAME_MS - spentMs)
                    } catch (_: InterruptedException) {
                        return
                    }
                }
            }
        }

        private fun handleEvents(events: List<GameEvent>) {
            for (e in events) {
                sfx?.play(e)
                when (e) {
                    GameEvent.GAME_OVER -> store?.save(synchronized(game) { game.highScore })
                    GameEvent.PLAYER_HIT -> post { performHapticFeedback(HapticFeedbackConstants.LONG_PRESS) }
                    else -> Unit
                }
            }
        }

        private fun drawFrame() {
            val canvas: Canvas = try {
                if (Build.VERSION.SDK_INT >= 26) holder.lockHardwareCanvas() else holder.lockCanvas()
            } catch (_: IllegalStateException) {
                null
            } ?: return
            try {
                synchronized(game) { renderer.draw(canvas, game, viewport, paused) }
            } finally {
                try {
                    holder.unlockCanvasAndPost(canvas)
                } catch (_: IllegalStateException) {
                    // Surface went away mid-frame; the loop is being stopped.
                }
            }
        }
    }

    companion object {
        /** Ship moves this many logical units per logical unit of finger travel. */
        const val DRAG_GAIN = 1.25f
        private const val MIN_FRAME_MS = 6L
        private const val EXCLUSION_DP = 200
    }
}
