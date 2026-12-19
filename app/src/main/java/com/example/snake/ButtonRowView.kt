package com.example.snake

import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.util.AttributeSet
import android.util.TypedValue
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View

enum class RowButton { LEFT, CENTRE, RIGHT }

enum class Glyph { SOUND_ON, SOUND_OFF, PLAY, PAUSE, CHECK, GEAR, CLOSE }

data class RowLabels(val left: Glyph, val centreIcon: Glyph, val centreText: String, val right: Glyph)

/** Row of raised buttons under the screen: round, yellow pill, round. */
class ButtonRowView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    var onPress: ((RowButton) -> Unit)? = null

    var labels = labelsFor(State.READY, inSettings = false, sound = true)
        set(value) {
            field = value
            contentDescription = "Sound ${if (value.left == Glyph.SOUND_ON) "on" else "off"}, " +
                "${value.centreText.lowercase()}, ${if (value.right == Glyph.GEAR) "settings" else "cancel"}"
            invalidate()
        }

    private val density = resources.displayMetrics.density
    private val roundD = 54 * density
    private val pillW = 152 * density
    private val pillH = 50 * density
    private val gap = 20 * density
    private val depth = 4 * density

    private val facePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.BUTTON }
    private val sidePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.BUTTON_SIDE }
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.BUTTON_RIM; style = Paint.Style.STROKE; strokeWidth = 1.5f * density
    }
    private val yellowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val yellowSidePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Chrome.YELLOW_SIDE }
    private val highlightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.HIGHLIGHT; style = Paint.Style.STROKE; strokeWidth = 1.5f * density
    }
    private val iconFill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val iconStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
        strokeWidth = 2.6f * density
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Chrome.YELLOW_TEXT
        typeface = Chrome.bold
        textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 15f, resources.displayMetrics)
        letterSpacing = 0.08f
    }
    private val rect = RectF()
    private val path = Path()

    private var pressed: RowButton? = null

    init {
        labels = labels
    }

    /** Horizontal centre of button [b], in view coordinates. */
    fun centreX(b: RowButton): Float {
        val cx = width / 2f
        val offset = pillW / 2 + gap + roundD / 2
        return when (b) {
            RowButton.LEFT -> cx - offset
            RowButton.CENTRE -> cx
            RowButton.RIGHT -> cx + offset
        }
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        val hit = buttonAt(e.x, width / 2f, pillW / 2 + gap / 2)
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                pressed = hit
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
            }
            MotionEvent.ACTION_UP -> {
                val p = pressed
                pressed = null
                if (p != null && p == hit) {
                    performClick()
                    onPress?.invoke(p)
                }
            }
            MotionEvent.ACTION_CANCEL -> pressed = null
        }
        invalidate()
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDraw(canvas: Canvas) {
        val cy = height / 2f - depth / 2
        drawRound(canvas, centreX(RowButton.LEFT), cy, labels.left, pressed == RowButton.LEFT)
        drawPill(canvas, width / 2f, cy, pressed == RowButton.CENTRE)
        drawRound(canvas, centreX(RowButton.RIGHT), cy, labels.right, pressed == RowButton.RIGHT)
    }

    private fun drawRound(canvas: Canvas, cx: Float, cy: Float, glyph: Glyph, down: Boolean) {
        val r = roundD / 2
        val sink = if (down) depth * 0.75f else 0f
        rect.set(cx - r, cy - r + depth, cx + r, cy + r + depth)
        Chrome.drawShadow(canvas, rect, r, density * 0.6f, oval = true)
        canvas.drawOval(rect, sidePaint)
        rect.set(cx - r, cy - r + sink, cx + r, cy + r + sink)
        canvas.drawOval(rect, facePaint)
        canvas.drawOval(rect, rimPaint)
        iconFill.color = Chrome.ICON
        iconStroke.color = Chrome.ICON
        drawGlyph(canvas, glyph, cx, cy + sink, r * 0.42f, Chrome.BUTTON)
    }

    private fun drawPill(canvas: Canvas, cx: Float, cy: Float, down: Boolean) {
        val r = pillH / 2
        val sink = if (down) depth * 0.75f else 0f
        rect.set(cx - pillW / 2, cy - r + depth, cx + pillW / 2, cy + r + depth)
        Chrome.drawShadow(canvas, rect, r, density * 0.6f)
        canvas.drawRoundRect(rect, r, r, yellowSidePaint)
        rect.set(cx - pillW / 2, cy - r + sink, cx + pillW / 2, cy + r + sink)
        yellowPaint.shader = LinearGradient(
            0f, rect.top, 0f, rect.bottom, Chrome.YELLOW_TOP, Chrome.YELLOW_BOTTOM, Shader.TileMode.CLAMP,
        )
        canvas.drawRoundRect(rect, r, r, yellowPaint)
        rect.inset(density, density)
        canvas.drawRoundRect(rect, r, r, highlightPaint)

        // Icon then label, centred together.
        val icon = 8 * density
        val space = 8 * density
        val textW = textPaint.measureText(labels.centreText)
        val total = icon * 2 + space + textW
        val left = cx - total / 2
        iconFill.color = Chrome.YELLOW_TEXT
        iconStroke.color = Chrome.YELLOW_TEXT
        drawGlyph(canvas, labels.centreIcon, left + icon, cy + sink, icon, Chrome.YELLOW_TOP)
        val baseline = cy + sink - (textPaint.descent() + textPaint.ascent()) / 2
        canvas.drawText(labels.centreText, left + icon * 2 + space, baseline, textPaint)
    }

    /** Draws [glyph] centred on ([cx], [cy]) within a box of half-size [s]; [bg] cuts holes. */
    private fun drawGlyph(canvas: Canvas, glyph: Glyph, cx: Float, cy: Float, s: Float, bg: Int) {
        path.reset()
        when (glyph) {
            Glyph.PLAY -> {
                path.moveTo(cx - s * 0.7f, cy - s)
                path.lineTo(cx + s, cy)
                path.lineTo(cx - s * 0.7f, cy + s)
                path.close()
                canvas.drawPath(path, iconFill)
            }
            Glyph.PAUSE -> {
                val w = s * 0.55f
                rect.set(cx - s * 0.85f, cy - s, cx - s * 0.85f + w, cy + s)
                canvas.drawRoundRect(rect, w / 3, w / 3, iconFill)
                rect.set(cx + s * 0.85f - w, cy - s, cx + s * 0.85f, cy + s)
                canvas.drawRoundRect(rect, w / 3, w / 3, iconFill)
            }
            Glyph.CHECK -> {
                path.moveTo(cx - s, cy)
                path.lineTo(cx - s * 0.3f, cy + s * 0.7f)
                path.lineTo(cx + s, cy - s * 0.75f)
                canvas.drawPath(path, iconStroke)
            }
            Glyph.CLOSE -> {
                val d = s * 0.75f
                canvas.drawLine(cx - d, cy - d, cx + d, cy + d, iconStroke)
                canvas.drawLine(cx + d, cy - d, cx - d, cy + d, iconStroke)
            }
            Glyph.GEAR -> {
                val save = canvas.save()
                val tooth = s * 0.32f
                for (i in 0 until 8) {
                    rect.set(cx - tooth / 2, cy - s, cx + tooth / 2, cy - s * 0.55f)
                    canvas.drawRoundRect(rect, tooth / 4, tooth / 4, iconFill)
                    canvas.rotate(45f, cx, cy)
                }
                canvas.restoreToCount(save)
                canvas.drawCircle(cx, cy, s * 0.68f, iconFill)
                val hole = iconFill.color
                iconFill.color = bg
                canvas.drawCircle(cx, cy, s * 0.28f, iconFill)
                iconFill.color = hole
            }
            Glyph.SOUND_ON, Glyph.SOUND_OFF -> {
                // Speaker: box + cone.
                val x0 = cx - s * 0.9f
                path.moveTo(x0, cy - s * 0.32f)
                path.lineTo(x0 + s * 0.4f, cy - s * 0.32f)
                path.lineTo(x0 + s * 0.95f, cy - s * 0.8f)
                path.lineTo(x0 + s * 0.95f, cy + s * 0.8f)
                path.lineTo(x0 + s * 0.4f, cy + s * 0.32f)
                path.lineTo(x0, cy + s * 0.32f)
                path.close()
                canvas.drawPath(path, iconFill)
                val wx = x0 + s * 1.25f
                if (glyph == Glyph.SOUND_ON) {
                    rect.set(wx - s * 0.5f, cy - s * 0.45f, wx + s * 0.4f, cy + s * 0.45f)
                    canvas.drawArc(rect, -50f, 100f, false, iconStroke)
                    rect.set(wx - s * 0.5f, cy - s * 0.9f, wx + s * 0.85f, cy + s * 0.9f)
                    canvas.drawArc(rect, -50f, 100f, false, iconStroke)
                } else {
                    val d = s * 0.35f
                    val mx = wx + s * 0.25f
                    canvas.drawLine(mx - d, cy - d, mx + d, cy + d, iconStroke)
                    canvas.drawLine(mx + d, cy - d, mx - d, cy + d, iconStroke)
                }
            }
        }
    }

    companion object {
        fun labelsFor(state: State, inSettings: Boolean, sound: Boolean): RowLabels {
            val left = if (sound) Glyph.SOUND_ON else Glyph.SOUND_OFF
            if (inSettings) return RowLabels(left, Glyph.CHECK, "DONE", Glyph.CLOSE)
            return when (state) {
                State.RUNNING -> RowLabels(left, Glyph.PAUSE, "PAUSE", Glyph.GEAR)
                State.PAUSED -> RowLabels(left, Glyph.PLAY, "RESUME", Glyph.GEAR)
                State.READY, State.OVER -> RowLabels(left, Glyph.PLAY, "PLAY", Glyph.GEAR)
            }
        }

        /** Left of the pill's left edge is LEFT, right of its right edge is RIGHT. */
        fun buttonAt(x: Float, centreX: Float, pillHalf: Float): RowButton = when {
            x < centreX - pillHalf -> RowButton.LEFT
            x > centreX + pillHalf -> RowButton.RIGHT
            else -> RowButton.CENTRE
        }
    }
}
