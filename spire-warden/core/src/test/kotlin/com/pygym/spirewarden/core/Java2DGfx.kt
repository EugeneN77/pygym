package com.pygym.spirewarden.core

import java.awt.BasicStroke
import java.awt.Color
import java.awt.Font
import java.awt.GradientPaint
import java.awt.Graphics2D
import java.awt.RenderingHints
import java.awt.geom.AffineTransform
import java.awt.geom.Ellipse2D
import java.awt.geom.Line2D
import java.awt.geom.Path2D
import java.awt.geom.Rectangle2D

/** Test-only [Gfx] that renders with Java2D, used to take screenshots on the JVM. */
class Java2DGfx(private val g2: Graphics2D) : Gfx {
    private val stack = ArrayDeque<AffineTransform>()
    private val fonts = HashMap<Float, Font>()

    init {
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g2.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON)
    }

    private fun c(color: Int) = Color(color, true)

    override fun fillRect(x: Float, y: Float, w: Float, h: Float, color: Int) {
        g2.color = c(color)
        g2.fill(Rectangle2D.Float(x, y, w, h))
    }

    override fun fillGradientV(x: Float, y: Float, w: Float, h: Float, top: Int, bottom: Int) {
        val old = g2.paint
        g2.paint = GradientPaint(0f, y, c(top), 0f, y + h, c(bottom))
        g2.fill(Rectangle2D.Float(x, y, w, h))
        g2.paint = old
    }

    override fun fillCircle(cx: Float, cy: Float, r: Float, color: Int) {
        g2.color = c(color)
        g2.fill(Ellipse2D.Float(cx - r, cy - r, 2 * r, 2 * r))
    }

    override fun strokeCircle(cx: Float, cy: Float, r: Float, width: Float, color: Int) {
        g2.color = c(color)
        g2.stroke = BasicStroke(width)
        g2.draw(Ellipse2D.Float(cx - r, cy - r, 2 * r, 2 * r))
    }

    override fun line(x1: Float, y1: Float, x2: Float, y2: Float, width: Float, color: Int) {
        g2.color = c(color)
        g2.stroke = BasicStroke(width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)
        g2.draw(Line2D.Float(x1, y1, x2, y2))
    }

    override fun fillPoly(pts: FloatArray, color: Int) {
        val p = Path2D.Float()
        p.moveTo(pts[0], pts[1])
        var i = 2
        while (i < pts.size - 1) {
            p.lineTo(pts[i], pts[i + 1]); i += 2
        }
        p.closePath()
        g2.color = c(color)
        g2.fill(p)
    }

    override fun text(s: String, x: Float, y: Float, size: Float, color: Int, align: Align) {
        g2.font = fonts.getOrPut(size) { Font(Font.MONOSPACED, Font.BOLD, 12).deriveFont(size) }
        val w = g2.fontMetrics.stringWidth(s)
        val dx = when (align) {
            Align.LEFT -> 0f
            Align.CENTER -> -w / 2f
            Align.RIGHT -> -w.toFloat()
        }
        g2.color = c(color)
        g2.drawString(s, x + dx, y)
    }

    override fun save() { stack.addLast(g2.transform) }
    override fun restore() { g2.transform = stack.removeLast() }
    override fun translate(dx: Float, dy: Float) { g2.translate(dx.toDouble(), dy.toDouble()) }
    override fun scale(sx: Float, sy: Float) { g2.scale(sx.toDouble(), sy.toDouble()) }
    override fun rotate(degrees: Float) { g2.rotate(Math.toRadians(degrees.toDouble())) }
}
