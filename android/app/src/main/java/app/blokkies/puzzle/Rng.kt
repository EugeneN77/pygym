package app.blokkies.puzzle

/** Seeded random numbers, bit-identical to the web prototype's mulberry32. */
class Mulberry32(seed: Int) {
    private var a = seed

    fun next(): Double {
        a += 0x6D2B79F5
        var t = (a xor (a ushr 15)) * (1 or a)
        t = (t + ((t xor (t ushr 7)) * (61 or t))) xor t
        return ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL) / 4294967296.0
    }
}

/** 32-bit FNV-1a over UTF-16 code units, as in the prototype. */
fun fnv1a(s: String): Int {
    var h = -2128831035 // 2166136261
    for (c in s) {
        h = h xor c.code
        h *= 16777619
    }
    return h
}
