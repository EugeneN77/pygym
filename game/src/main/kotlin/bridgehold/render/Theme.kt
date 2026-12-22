package bridgehold.render

import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.math.Vector3

fun rgb(hex: Int, alpha: Float = 1f) =
    Color((hex shr 16 and 255) / 255f, (hex shr 8 and 255) / 255f, (hex and 255) / 255f, alpha)

/** The look of each of the three bridges. */
enum class Theme(
    val title: String,
    val fog: Color,
    val deck: Color,
    val rail: Color,
    val deep: Color,
    val shallow: Color,
    val foam: Color,
    val sun: Color,
    val sky: Color,
    val ground: Color,
    /** Direction the light travels. */
    val light: Vector3,
    val bossTint: Color,
) {
    HARBOUR(
        "Harbour Bridge",
        fog = rgb(0x8CC4E0), deck = rgb(0xB3A6AD), rail = rgb(0x8A5B3C),
        deep = rgb(0x0F5C9C), shallow = rgb(0x1F8FCB), foam = rgb(0xBDEBFF),
        sun = rgb(0xFFF1D6), sky = rgb(0x8FB4DC), ground = rgb(0x6B5C66),
        light = Vector3(0.45f, -1f, -0.7f).nor(), bossTint = rgb(0xB4552F),
    ),
    DESERT(
        "Desert Bridge",
        fog = rgb(0xF3B27A), deck = rgb(0xD9AE7C), rail = rgb(0x9A4F33),
        deep = rgb(0xB9713F), shallow = rgb(0xD99757), foam = rgb(0xF7CF8E),
        sun = rgb(0xFFD9A0), sky = rgb(0xC78FA0), ground = rgb(0x8A5442),
        light = Vector3(-0.75f, -1f, -0.7f).nor(), bossTint = rgb(0x7A3FA0),
    ),
    FROZEN(
        "Frozen Bridge",
        fog = rgb(0x3D5A94), deck = rgb(0x93A6CF), rail = rgb(0x5C6FA8),
        deep = rgb(0x1B3C78), shallow = rgb(0x3E74B8), foam = rgb(0xDDF3FF),
        sun = rgb(0xCFE2FF), sky = rgb(0x6F8FD0), ground = rgb(0x3D4A78),
        light = Vector3(0.5f, -1f, -0.6f).nor(), bossTint = rgb(0x3FA0B4),
    );

    companion object {
        /** Ten levels on each bridge. */
        fun forLevel(number: Int) = entries[((number - 1) / 10).coerceIn(0, entries.lastIndex)]
    }
}
