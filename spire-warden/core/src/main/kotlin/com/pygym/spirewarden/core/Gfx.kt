package com.pygym.spirewarden.core

/** Text alignment relative to the x coordinate passed to [Gfx.text]. */
enum class Align { LEFT, CENTER, RIGHT }

/**
 * Minimal drawing surface the game renders to. Colors are ARGB ints.
 * Android implements it with Canvas; tests implement it with Java2D to take screenshots.
 */
interface Gfx {
    fun fillRect(x: Float, y: Float, w: Float, h: Float, color: Int)
    fun fillGradientV(x: Float, y: Float, w: Float, h: Float, top: Int, bottom: Int)
    fun fillCircle(cx: Float, cy: Float, r: Float, color: Int)
    fun strokeCircle(cx: Float, cy: Float, r: Float, width: Float, color: Int)
    fun line(x1: Float, y1: Float, x2: Float, y2: Float, width: Float, color: Int)

    /** Filled polygon from interleaved points: x0, y0, x1, y1, ... */
    fun fillPoly(pts: FloatArray, color: Int)
    fun text(s: String, x: Float, y: Float, size: Float, color: Int, align: Align = Align.LEFT)

    fun save()
    fun restore()
    fun translate(dx: Float, dy: Float)
    fun scale(sx: Float, sy: Float)
    fun rotate(degrees: Float)
}

/** Services the platform provides to the game. */
interface Host {
    fun playSound(sound: Sound) {}
    fun haptic() {}
    fun loadHighScore(difficulty: Difficulty): Int = 0
    fun saveHighScore(difficulty: Difficulty, score: Int) {}
    fun loadDifficulty(): Difficulty = Difficulty.NORMAL
    fun saveDifficulty(difficulty: Difficulty) {}
    fun loadMuted(): Boolean = false
    fun saveMuted(muted: Boolean) {}
}

enum class Sound { CAST, HIT, DIVE, PLAYER_DOWN, RUNE, SHIELD_BREAK, EXTRA_LIFE, WAVE_START, EMBER }

fun argb(a: Int, r: Int, g: Int, b: Int): Int = (a shl 24) or (r shl 16) or (g shl 8) or b

/** Replaces the alpha channel of [color]; [alpha] in 0..1. */
fun withAlpha(color: Int, alpha: Float): Int {
    val a = (alpha.coerceIn(0f, 1f) * 255f).toInt()
    return (a shl 24) or (color and 0x00FFFFFF)
}
