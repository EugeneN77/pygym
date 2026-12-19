package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min

/** Raised cross-shaped D-pad sitting in a round recess. */
class KeypadView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    /** Arrow pressed, or null for the centre. */
    var onKey: ((Dir?) -> Unit)? = null

    private val density = resources.displayMetrics.density

    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.WELL_RIM }
    private val wellPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.WELL }
    private val wellShadePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val crossShadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x66000000 }
    private val sidePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.CROSS_SIDE }
    private val facePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = KEY }
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.HIGHLIGHT; style = Paint.Style.STROKE; strokeWidth = 1.5f * density
    }
    private val pressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF000000.toInt() }
    private val arrowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.ICON }
    private val dimplePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val cross = Path()
    private val tmp = Path()

    private var cx = 0f
    private var cy = 0f
    private var well = 0f
    private var arm = 0f
    private var reach = 0f

    /** Highlighted key: Dir.ordinal, CENTRE, or NONE. Fades out after release. */
    private var pressed = NONE
    private var held = false
    private var releasedAt = 0L

    init {
        contentDescription = "Direction pad"
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        well = min(w - paddingLeft - paddingRight, h - paddingTop - paddingBottom) * 0.42f
        arm = well * 0.27f
        reach = well * 0.80f
        cx = paddingLeft + (w - paddingLeft - paddingRight) / 2f
        cy = paddingTop + (h - paddingTop - paddingBottom) / 2f

        val r = arm * 0.35f
        cross.reset()
        tmp.reset()
        cross.addRoundRect(cx - reach, cy - arm, cx + reach, cy + arm, r, r, Path.Direction.CW)
        tmp.addRoundRect(cx - arm, cy - reach, cx + arm, cy + reach, r, r, Path.Direction.CW)
        cross.op(tmp, Path.Op.UNION)

        wellShadePaint.shader = LinearGradient(
            0f, cy - well, 0f, cy, 0x55000000, 0x00000000, Shader.TileMode.CLAMP,
        )
        val d = arm * 0.62f
        dimplePaint.shader = LinearGradient(
            0f, cy - d, 0f, cy + d, 0xFF1C2D63.toInt(), 0xFF34508F.toInt(), Shader.TileMode.CLAMP,
        )
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = e.actionIndex
                val dir = keyAt(e.getX(i) - cx, e.getY(i) - cy, arm)
                pressed = dir?.ordinal ?: CENTRE
                held = true
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onKey?.invoke(dir)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                held = false
                releasedAt = SystemClock.uptimeMillis()
                if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
            }
        }
        invalidate()
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDraw(canvas: Canvas) {
        // Recess: lighter rim, dark well, shading from the top edge.
        rect.set(cx - well, cy - well, cx + well, cy + well)
        Chrome.drawShadow(canvas, rect, well, density * 0.5f, oval = true)
        canvas.drawOval(rect, rimPaint)
        val inner = well - 3 * density
        rect.set(cx - inner, cy - inner, cx + inner, cy + inner)
        canvas.drawOval(rect, wellPaint)
        canvas.drawOval(rect, wellShadePaint)

        // Raised cross: shadow, side, face, highlight edge.
        val save = canvas.save()
        canvas.translate(0f, 7 * density)
        canvas.drawPath(cross, crossShadowPaint)
        canvas.translate(0f, -2.5f * density)
        canvas.drawPath(cross, sidePaint)
        canvas.restoreToCount(save)
        canvas.drawPath(cross, facePaint)
        canvas.drawPath(cross, edgePaint)

        val pressAlpha = if (held) 1f else 1f - (SystemClock.uptimeMillis() - releasedAt) / FADE_MS.toFloat()
        if (pressed in 0..3 && pressAlpha > 0f) {
            pressPaint.alpha = (70 * pressAlpha).toInt()
            val d = Dir.entries[pressed]
            val save2 = canvas.save()
            canvas.clipPath(cross)
            when (d) {
                Dir.UP -> canvas.drawRect(cx - arm, cy - reach, cx + arm, cy - arm, pressPaint)
                Dir.DOWN -> canvas.drawRect(cx - arm, cy + arm, cx + arm, cy + reach, pressPaint)
                Dir.LEFT -> canvas.drawRect(cx - reach, cy - arm, cx - arm, cy + arm, pressPaint)
                Dir.RIGHT -> canvas.drawRect(cx + arm, cy - arm, cx + reach, cy + arm, pressPaint)
            }
            canvas.restoreToCount(save2)
        }

        for (dir in Dir.entries) drawArrow(canvas, dir)

        // Concave centre.
        canvas.drawCircle(cx, cy, arm * 0.62f, dimplePaint)

        if (!held && pressAlpha > 0f) postInvalidateOnAnimation()
    }

    private fun drawArrow(canvas: Canvas, dir: Dir) {
        val px = cx + dir.dx * reach * 0.66f
        val py = cy + dir.dy * reach * 0.66f
        val s = arm * 0.42f
        tmp.reset()
        tmp.moveTo(px + dir.dx * s, py + dir.dy * s)
        tmp.lineTo(px - dir.dx * s * 0.6f + dir.dy * s, py - dir.dy * s * 0.6f + dir.dx * s)
        tmp.lineTo(px - dir.dx * s * 0.6f - dir.dy * s, py - dir.dy * s * 0.6f - dir.dx * s)
        tmp.close()
        canvas.drawPath(tmp, arrowPaint)
    }

    companion object {
        const val KEY = Chrome.CROSS
        private const val NONE = -1
        private const val CENTRE = 4
        private const val FADE_MS = 180L

        /**
         * Which key a touch at offset ([dx], [dy]) from the pad's centre hits.
         * Inside [centerRadius] is the centre key (null); elsewhere the dominant axis wins,
         * so the whole view is a hit target.
         */
        fun keyAt(dx: Float, dy: Float, centerRadius: Float): Dir? = when {
            hypot(dx, dy) < centerRadius -> null
            abs(dx) > abs(dy) -> if (dx > 0) Dir.RIGHT else Dir.LEFT
            else -> if (dy > 0) Dir.DOWN else Dir.UP
        }
    }
}
