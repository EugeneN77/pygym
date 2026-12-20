package app.blokkies.ink

import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.cos
import kotlin.math.sin

class PointCloudRecogniserTest {
    /** Same distortions as the prototype's check: slant, rotation, stretch, jitter, reversed strokes. */
    @Test
    fun distortedTemplates() {
        var seed = 7L
        fun rand(): Double { seed = (seed * 16807) % 2147483647; return seed / 2147483647.0 }
        val rec = PointCloudRecogniser()
        var top1 = 0; var top3 = 0; var n = 0
        val misses = StringBuilder()
        for ((letter, variants) in PointCloudRecogniser.templates) {
            for (k in 0 until 20) {
                val v = variants[k % variants.size]
                val ang = (rand() - 0.5) * 0.3; val sx = 0.85 + rand() * 0.3; val sy = 0.85 + rand() * 0.3; val sh = (rand() - 0.5) * 0.3
                val strokes = v.map { s ->
                    val pts = ArrayList<Pair<Double, Double>>()
                    for (i in s.indices) {
                        if (i > 0) for (t in 1 until 4) {
                            val (x0, y0) = s[i - 1]; val (x1, y1) = s[i]
                            pts += Pair(x0 + (x1 - x0) * t / 4.0, y0 + (y1 - y0) * t / 4.0)
                        }
                        pts += Pair(s[i].first.toDouble(), s[i].second.toDouble())
                    }
                    val p = pts.map { (x0, y) ->
                        val x = x0 + sh * y
                        val xr = x * cos(ang) - y * sin(ang); val yr = x * sin(ang) + y * cos(ang)
                        Pt((xr * sx * 30 + (rand() - .5) * 1.5).toFloat(), (yr * sy * 30 + (rand() - .5) * 1.5).toFloat())
                    }
                    if (rand() < 0.5) p.reversed() else p
                }
                val res = rec.rank(strokes)
                n++
                if (res.firstOrNull() == letter) top1++ else misses.append(letter).append("->").append(res.firstOrNull()).append(' ')
                if (letter in res.take(3)) top3++
            }
        }
        val p1 = top1 * 100.0 / n; val p3 = top3 * 100.0 / n
        assertTrue("first guess $p1% (misses: $misses)", p1 >= 90.0)
        assertTrue("top three $p3%", p3 >= 99.0)
    }

    @Test
    fun onlyCapitalLettersOnce() {
        val res = PointCloudRecogniser().rank(listOf(listOf(Pt(0f, 0f), Pt(0f, 30f))))
        assertTrue(res.all { it in 'A'..'Z' })
        assertTrue(res.size == res.toSet().size && res.size == 26)
    }
}
