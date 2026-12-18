package com.example.snake

data class TrailPoint(val x: Float, val y: Float, /** 0 = just now, 1 = about to vanish. */ val age: Float)

/** Recent thumb positions that fade out after [maxAgeMs]. */
class ThumbTrail(private val maxAgeMs: Long) {
    private class Raw(val x: Float, val y: Float, val t: Long)

    private val raw = ArrayDeque<Raw>()

    fun add(x: Float, y: Float, t: Long) {
        raw.addLast(Raw(x, y, t))
    }

    fun points(now: Long): List<TrailPoint> {
        prune(now)
        return raw.map { TrailPoint(it.x, it.y, (now - it.t).toFloat() / maxAgeMs) }
    }

    fun isEmpty(now: Long): Boolean {
        prune(now)
        return raw.isEmpty()
    }

    private fun prune(now: Long) {
        while (raw.isNotEmpty() && now - raw.first().t >= maxAgeMs) raw.removeFirst()
    }
}
