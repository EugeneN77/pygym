package dev.pygym

import androidx.compose.foundation.Canvas
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics

/**
 * Decorative header art drawn on a Canvas: layered hills, a sun and a dotted
 * path climbing to a summit flag — the learning path, one exercise at a time.
 * [progress] (0..1) moves the hiker marker along the path.
 */
@Composable
fun Landscape(progress: Float, modifier: Modifier = Modifier) {
    val dark = MaterialTheme.colorScheme.isDark
    val primary = MaterialTheme.colorScheme.primary
    val accent = MaterialTheme.colorScheme.secondary
    val skyTop = if (dark) Color(0xFF16213A) else Color(0xFFDDEBFF)
    val skyBottom = if (dark) Color(0xFF0F1420) else Color(0xFFF6F7FB)
    val far = if (dark) Color(0xFF1E2B47) else Color(0xFFC5D6F2)
    val mid = if (dark) Color(0xFF1A3B3A) else Color(0xFFA7DCC4)
    val near = if (dark) Color(0xFF14503D) else Color(0xFF6CCB9F)
    Canvas(modifier.clearAndSetSemantics { }) {
        val w = size.width
        val h = size.height
        drawRect(Brush.verticalGradient(listOf(skyTop, skyBottom)))
        drawCircle(accent.copy(alpha = 0.85f), radius = h * 0.13f, center = Offset(w * 0.82f, h * 0.28f))
        fun ridge(color: Color, base: Float, peaks: List<Pair<Float, Float>>) {
            val p = Path().apply {
                moveTo(0f, h)
                lineTo(0f, h * base)
                peaks.forEach { (x, y) -> lineTo(w * x, h * y) }
                lineTo(w, h * base)
                lineTo(w, h)
                close()
            }
            drawPath(p, color)
        }
        ridge(far, 0.55f, listOf(0.12f to 0.42f, 0.3f to 0.18f, 0.46f to 0.4f, 0.62f to 0.26f, 0.8f to 0.45f, 0.92f to 0.38f))
        ridge(mid, 0.7f, listOf(0.15f to 0.6f, 0.35f to 0.5f, 0.55f to 0.62f, 0.75f to 0.52f, 0.95f to 0.64f))
        ridge(near, 0.86f, listOf(0.2f to 0.8f, 0.5f to 0.88f, 0.8f to 0.78f))

        // Path from bottom-left to the summit at (0.3, 0.18).
        val pts = listOf(0.04f to 0.97f, 0.16f to 0.82f, 0.1f to 0.64f, 0.22f to 0.5f, 0.18f to 0.34f, 0.3f to 0.18f)
            .map { (x, y) -> Offset(w * x, h * y) }
        val path = Path().apply {
            moveTo(pts[0].x, pts[0].y)
            pts.drop(1).forEach { lineTo(it.x, it.y) }
        }
        drawPath(path, Color.White.copy(alpha = if (dark) 0.35f else 0.8f),
            style = Stroke(width = h * 0.012f, cap = StrokeCap.Round,
                pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(h * 0.03f, h * 0.03f))))
        val top = pts.last()
        drawLine(Color.White, top, top.copy(y = top.y - h * 0.12f), strokeWidth = h * 0.01f)
        drawPath(Path().apply {
            moveTo(top.x, top.y - h * 0.12f)
            lineTo(top.x + h * 0.08f, top.y - h * 0.095f)
            lineTo(top.x, top.y - h * 0.07f)
            close()
        }, accent)

        // Marker position along the polyline.
        val segments = pts.zipWithNext()
        val lengths = segments.map { (a, b) -> (b - a).getDistance() }
        var remaining = lengths.sum() * progress.coerceIn(0f, 1f)
        var marker = pts.first()
        for ((i, seg) in segments.withIndex()) {
            if (remaining <= lengths[i]) {
                val t = if (lengths[i] == 0f) 0f else remaining / lengths[i]
                marker = seg.first + (seg.second - seg.first) * t
                break
            }
            remaining -= lengths[i]
            marker = seg.second
        }
        drawCircle(Color.White, radius = h * 0.045f, center = marker)
        drawCircle(primary, radius = h * 0.03f, center = marker)
    }
}
