package com.pygym.spirewarden

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.Typeface
import com.pygym.spirewarden.core.Align
import com.pygym.spirewarden.core.Gfx

/** [Gfx] backed by an Android [Canvas]. Reuses its Paint and Path objects to avoid per-frame garbage. */
class AndroidGfx : Gfx {
    var canvas: Canvas? = null

    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }
    private val gradPaint = Paint()
    private val path = Path()
    private var gradKey = 0L
    private var gradShader: LinearGradient? = null

    override fun fillRect(x: Float, y: Float, w: Float, h: Float, color: Int) {
        fill.color = color
        canvas?.drawRect(x, y, x + w, y + h, fill)
    }

    override fun fillGradientV(x: Float, y: Float, w: Float, h: Float, top: Int, bottom: Int) {
        val key = (top.toLong() shl 32) xor bottom.toLong() xor (y.toBits().toLong() shl 16) xor h.toBits().toLong()
        if (gradShader == null || key != gradKey) {
            gradShader = LinearGradient(0f, y, 0f, y + h, top, bottom, Shader.TileMode.CLAMP)
            gradKey = key
        }
        gradPaint.shader = gradShader
        canvas?.drawRect(x, y, x + w, y + h, gradPaint)
    }

    override fun fillCircle(cx: Float, cy: Float, r: Float, color: Int) {
        fill.color = color
        canvas?.drawCircle(cx, cy, r, fill)
    }

    override fun strokeCircle(cx: Float, cy: Float, r: Float, width: Float, color: Int) {
        stroke.color = color
        stroke.strokeWidth = width
        canvas?.drawCircle(cx, cy, r, stroke)
    }

    override fun line(x1: Float, y1: Float, x2: Float, y2: Float, width: Float, color: Int) {
        stroke.color = color
        stroke.strokeWidth = width
        canvas?.drawLine(x1, y1, x2, y2, stroke)
    }

    override fun fillPoly(pts: FloatArray, color: Int) {
        if (pts.size < 6) return
        path.rewind()
        path.moveTo(pts[0], pts[1])
        var i = 2
        while (i < pts.size - 1) {
            path.lineTo(pts[i], pts[i + 1])
            i += 2
        }
        path.close()
        fill.color = color
        canvas?.drawPath(path, fill)
    }

    override fun text(s: String, x: Float, y: Float, size: Float, color: Int, align: Align) {
        textPaint.color = color
        textPaint.textSize = size
        textPaint.textAlign = when (align) {
            Align.LEFT -> Paint.Align.LEFT
            Align.CENTER -> Paint.Align.CENTER
            Align.RIGHT -> Paint.Align.RIGHT
        }
        canvas?.drawText(s, x, y, textPaint)
    }

    override fun save() { canvas?.save() }
    override fun restore() { canvas?.restore() }
    override fun translate(dx: Float, dy: Float) { canvas?.translate(dx, dy) }
    override fun scale(sx: Float, sy: Float) { canvas?.scale(sx, sy) }
    override fun rotate(degrees: Float) { canvas?.rotate(degrees) }
}
