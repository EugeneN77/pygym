package app.blokkies.ink

import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Built-in capital-letter recogniser ($P point-cloud matcher), ported from the prototype.
 * Used until Google's handwriting model has downloaded, and to fill in any letters ML Kit
 * didn't suggest.
 */
class PointCloudRecogniser : Recogniser {
    private class P(val x: Double, val y: Double, val id: Int)
    private class Template(val letter: Char, val pts: List<P>)

    private val prepared: List<Template> = templates.flatMap { (letter, variants) ->
        variants.map { v -> Template(letter, normalise(v.flatMapIndexed { id, s -> s.map { P(it.first.toDouble(), it.second.toDouble(), id) } })) }
    }

    override suspend fun recognise(strokes: List<Stroke>): List<Char> = rank(strokes)

    fun rank(strokes: List<Stroke>): List<Char> {
        val pts = strokes.filter { it.isNotEmpty() }.flatMapIndexed { id, s -> s.map { P(it.x.toDouble(), it.y.toDouble(), id) } }
        if (pts.size < 2) return ('A'..'Z').toList()
        val cand = normalise(pts)
        val best = HashMap<Char, Double>()
        for (t in prepared) {
            val d = match(cand, t.pts)
            if (d < (best[t.letter] ?: Double.MAX_VALUE)) best[t.letter] = d
        }
        return best.entries.sortedBy { it.value }.map { it.key }
    }

    private fun dist(a: P, b: P) = hypot(a.x - b.x, a.y - b.y)

    private fun pathLen(p: List<P>): Double {
        var d = 0.0
        for (i in 1 until p.size) if (p[i].id == p[i - 1].id) d += dist(p[i - 1], p[i])
        return d
    }

    private fun resample(src: List<P>, n: Int): List<P> {
        val p = src.toMutableList()
        val interval = pathLen(p) / (n - 1)
        var d = 0.0
        val out = arrayListOf(p[0])
        var i = 1
        while (i < p.size) {
            if (p[i].id == p[i - 1].id) {
                val seg = dist(p[i - 1], p[i])
                if (d + seg >= interval && seg > 0) {
                    val t = (interval - d) / seg
                    val q = P(p[i - 1].x + t * (p[i].x - p[i - 1].x), p[i - 1].y + t * (p[i].y - p[i - 1].y), p[i].id)
                    out += q
                    p.add(i, q)
                    d = 0.0
                } else d += seg
            }
            i++
        }
        while (out.size < n) out += p.last()
        return out.take(n)
    }

    private fun normalise(src: List<P>): List<P> {
        val pts = resample(src, NP)
        var x0 = Double.MAX_VALUE; var y0 = Double.MAX_VALUE; var x1 = -Double.MAX_VALUE; var y1 = -Double.MAX_VALUE
        for (q in pts) { x0 = min(x0, q.x); y0 = min(y0, q.y); x1 = max(x1, q.x); y1 = max(y1, q.y) }
        val s = max(x1 - x0, y1 - y0).takeIf { it > 0 } ?: 1.0
        val scaled = pts.map { P((it.x - x0) / s, (it.y - y0) / s, it.id) }
        val cx = scaled.sumOf { it.x } / scaled.size
        val cy = scaled.sumOf { it.y } / scaled.size
        return scaled.map { P(it.x - cx, it.y - cy, it.id) }
    }

    private fun cloudDist(a: List<P>, b: List<P>, start: Int): Double {
        val n = a.size
        val used = BooleanArray(n)
        var sum = 0.0
        var i = start
        do {
            var idx = -1
            var best = Double.MAX_VALUE
            for (j in 0 until n) if (!used[j]) {
                val d = dist(a[i], b[j])
                if (d < best) { best = d; idx = j }
            }
            used[idx] = true
            sum += (1 - ((i - start + n) % n).toDouble() / n) * best
            i = (i + 1) % n
        } while (i != start)
        return sum
    }

    private fun match(a: List<P>, b: List<P>): Double {
        val step = floor(sqrt(NP.toDouble())).toInt()
        var best = Double.MAX_VALUE
        var i = 0
        while (i < NP) {
            best = min(best, min(cloudDist(a, b, i), cloudDist(b, a, i)))
            i += step
        }
        return best
    }

    companion object {
        private const val NP = 32
        private fun l(vararg v: Float) = v.toList().chunked(2) { Pair(it[0], it[1]) }
        private fun arc(cx: Float, cy: Float, rx: Float, ry: Float, a0: Float, a1: Float, n: Int = 14) = (0..n).map { i ->
            val a = Math.toRadians((a0 + (a1 - a0) * i / n).toDouble())
            Pair((cx + rx * cos(a)).toFloat(), (cy - ry * sin(a)).toFloat())
        }
        private val o = arc(0.4f, 0.5f, 0.4f, 0.5f, 90f, 450f, 24)
        private val pBowl = l(0f, 0f, 0.4f, 0f) + arc(0.4f, 0.25f, 0.3f, 0.25f, 90f, -90f) + l(0f, 0.5f)

        /** Letter shapes in a 0..1 box, y pointing down. Several entries are variants. */
        val templates: Map<Char, List<List<List<Pair<Float, Float>>>>> = mapOf(
            'A' to listOf(listOf(l(0f, 1f, 0.4f, 0f, 0.8f, 1f), l(0.18f, 0.6f, 0.62f, 0.6f))),
            'B' to listOf(listOf(l(0f, 0f, 0f, 1f), pBowl,
                l(0f, 0.5f, 0.45f, 0.5f) + arc(0.45f, 0.75f, 0.3f, 0.25f, 90f, -90f) + l(0f, 1f))),
            'C' to listOf(listOf(arc(0.45f, 0.5f, 0.45f, 0.5f, 45f, 315f, 20))),
            'D' to listOf(listOf(l(0f, 0f, 0f, 1f), l(0f, 0f, 0.25f, 0f) + arc(0.25f, 0.5f, 0.45f, 0.5f, 90f, -90f) + l(0f, 1f))),
            'E' to listOf(
                listOf(l(0.7f, 0f, 0f, 0f, 0f, 1f, 0.7f, 1f), l(0f, 0.5f, 0.55f, 0.5f)),
                listOf(l(0.7f, 0f, 0f, 0f, 0f, 0.5f, 0.55f, 0.5f), l(0f, 0.5f, 0f, 1f, 0.7f, 1f)),
            ),
            'F' to listOf(listOf(l(0.7f, 0f, 0f, 0f, 0f, 1f), l(0f, 0.5f, 0.55f, 0.5f))),
            'G' to listOf(
                listOf(arc(0.45f, 0.5f, 0.45f, 0.5f, 45f, 355f, 20), l(0.5f, 0.55f, 0.9f, 0.55f, 0.9f, 0.95f)),
                listOf(arc(0.45f, 0.5f, 0.45f, 0.5f, 45f, 360f, 20) + l(0.5f, 0.5f)),
            ),
            'H' to listOf(listOf(l(0f, 0f, 0f, 1f), l(0.7f, 0f, 0.7f, 1f), l(0f, 0.5f, 0.7f, 0.5f))),
            'I' to listOf(listOf(l(0.5f, 0f, 0.5f, 1f)), listOf(l(0.2f, 0f, 0.8f, 0f), l(0.5f, 0f, 0.5f, 1f), l(0.2f, 1f, 0.8f, 1f))),
            'J' to listOf(
                listOf(l(0.7f, 0f, 0.7f, 0.7f) + arc(0.4f, 0.7f, 0.3f, 0.3f, 0f, -180f)),
                listOf(l(0.3f, 0f, 0.9f, 0f), l(0.7f, 0f, 0.7f, 0.7f) + arc(0.4f, 0.7f, 0.3f, 0.3f, 0f, -180f)),
            ),
            'K' to listOf(
                listOf(l(0f, 0f, 0f, 1f), l(0.7f, 0f, 0f, 0.55f, 0.7f, 1f)),
                listOf(l(0f, 0f, 0f, 1f), l(0.7f, 0f, 0f, 0.55f), l(0.2f, 0.42f, 0.7f, 1f)),
            ),
            'L' to listOf(listOf(l(0f, 0f, 0f, 1f, 0.6f, 1f))),
            'M' to listOf(listOf(l(0f, 1f, 0f, 0f, 0.4f, 0.6f, 0.8f, 0f, 0.8f, 1f)), listOf(l(0f, 1f, 0f, 0f, 0.4f, 1f, 0.8f, 0f, 0.8f, 1f))),
            'N' to listOf(listOf(l(0f, 1f, 0f, 0f, 0.7f, 1f, 0.7f, 0f))),
            'O' to listOf(listOf(o)),
            'P' to listOf(listOf(l(0f, 0f, 0f, 1f), pBowl)),
            'Q' to listOf(listOf(o, l(0.5f, 0.7f, 0.9f, 1.05f))),
            'R' to listOf(listOf(l(0f, 0f, 0f, 1f), pBowl, l(0.25f, 0.5f, 0.75f, 1f))),
            'S' to listOf(listOf(arc(0.4f, 0.25f, 0.38f, 0.25f, 20f, 270f) + arc(0.4f, 0.75f, 0.4f, 0.25f, 90f, -160f))),
            'T' to listOf(listOf(l(0f, 0f, 0.8f, 0f), l(0.4f, 0f, 0.4f, 1f))),
            'U' to listOf(listOf(l(0f, 0f, 0f, 0.65f) + arc(0.35f, 0.65f, 0.35f, 0.35f, 180f, 360f) + l(0.7f, 0f))),
            'V' to listOf(listOf(l(0f, 0f, 0.4f, 1f, 0.8f, 0f))),
            'W' to listOf(listOf(l(0f, 0f, 0.25f, 1f, 0.5f, 0.35f, 0.75f, 1f, 1f, 0f)), listOf(l(0f, 0f, 0.25f, 1f, 0.5f, 0f, 0.75f, 1f, 1f, 0f))),
            'X' to listOf(listOf(l(0f, 0f, 0.8f, 1f), l(0.8f, 0f, 0f, 1f))),
            'Y' to listOf(
                listOf(l(0f, 0f, 0.4f, 0.5f, 0.8f, 0f), l(0.4f, 0.5f, 0.4f, 1f)),
                listOf(l(0f, 0f, 0.4f, 0.5f), l(0.8f, 0f, 0f, 1f)),
            ),
            'Z' to listOf(listOf(l(0f, 0f, 0.8f, 0f, 0f, 1f, 0.8f, 1f))),
        )
    }
}
