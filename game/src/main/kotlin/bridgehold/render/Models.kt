package bridgehold.render

import bridgehold.rules.Bridge
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.hypot

/**
 * Every shape in the game. Figures stand on height 0. Soldiers and the mech look up the bridge
 * (towards -z), zombies and the boss look at the player (towards +z).
 */
object Models {
    fun soldier() = model {
        limb(0.42f, 0.75f) {
            paint(0x24386B); tube(0.09f, 0.42f, 0f, 0.09f, 0.1f, 0f, 0.085f, 0.065f, 5, capStart = false)
            paint(0x1B1F33); box(0.09f, 0f, -0.03f, 0.14f, 0.11f, 0.22f)
        }
        limb(0.42f, -0.75f) {
            paint(0x24386B); tube(-0.09f, 0.42f, 0f, -0.09f, 0.1f, 0f, 0.085f, 0.065f, 5, capStart = false)
            paint(0x1B1F33); box(-0.09f, 0f, -0.03f, 0.14f, 0.11f, 0.22f)
        }
        paint(0x2F62C9); box(0f, 0.38f, 0f, 0.32f, 0.4f, 0.23f, 1.16f, 1.05f)
        paint(0xD8B25A); box(0f, 0.4f, 0f, 0.335f, 0.055f, 0.245f)
        paint(0x1D3F8C); box(0f, 0.46f, 0.17f, 0.26f, 0.29f, 0.13f, 0.86f)
        paint(0xC9A15A); tube(-0.15f, 0.79f, 0.17f, 0.15f, 0.79f, 0.17f, 0.055f, sides = 6)
        paint(0x3F7BEA); ball(0.2f, 0.74f, 0f, 0.09f, sides = 6, rings = 3); ball(-0.2f, 0.74f, 0f, 0.09f, sides = 6, rings = 3)
        paint(0x2F62C9)
        tube(0.2f, 0.72f, 0f, 0.14f, 0.6f, -0.24f, 0.06f, 0.05f, 5)
        tube(-0.2f, 0.72f, 0f, 0.0f, 0.62f, -0.34f, 0.06f, 0.05f, 5)
        paint(0xE8B48C); ball(0f, 0.92f, -0.02f, 0.125f, 0.13f, 0.125f, 6, 4)
        paint(0x3F7BEA); ball(0f, 0.93f, 0f, 0.175f, 0.17f, 0.185f, 8, 3, from = 0f)
        paint(0x2A55B4); tube(0f, 0.915f, 0f, 0f, 0.945f, 0f, 0.205f, 0.19f, 8)
        paint(0xBFD9FF); box(0f, 1.0f, 0.01f, 0.05f, 0.125f, 0.27f, 1f, 0.45f)
        paint(0x30343F); box(0.09f, 0.6f, -0.35f, 0.055f, 0.08f, 0.62f)
        paint(0x6B4A2E); box(0.09f, 0.57f, -0.05f, 0.06f, 0.1f, 0.2f)
        paint(0x9AA3B5); tube(0.09f, 0.655f, -0.6f, 0.09f, 0.655f, -0.78f, 0.022f, sides = 4)
    }

    /** Parts marked with a tint take the colour of the zombie's wave. */
    fun zombie() = model {
        limb(0.44f, 0.6f) {
            paint(0x5B5566); tube(0.1f, 0.44f, 0f, 0.1f, 0f, 0.02f, 0.09f, 0.07f, 4, capStart = false)
        }
        limb(0.44f, -0.6f) {
            paint(0x4B4656); tube(-0.1f, 0.44f, 0f, -0.1f, 0f, 0.02f, 0.09f, 0.07f, 4, capStart = false)
        }
        paint(0xFFFFFF, tint = 1f); box(0f, 0.4f, 0.02f, 0.3f, 0.42f, 0.21f, 1.24f, 1f)
        paint(0xB0B0B0, tint = 1f); box(0f, 0.36f, 0.02f, 0.33f, 0.08f, 0.24f)
        limb(0.76f, 0.22f) {
            paint(0xFFFFFF, tint = 1f); tube(0.2f, 0.76f, 0f, 0.2f, 0.72f, 0.2f, 0.075f, 0.065f, 4)
            paint(0x9FB07A); tube(0.2f, 0.72f, 0.2f, 0.16f, 0.72f, 0.46f, 0.05f, 0.06f, 4, capStart = false)
        }
        limb(0.76f, -0.22f) {
            paint(0xFFFFFF, tint = 1f); tube(-0.2f, 0.76f, 0f, -0.2f, 0.7f, 0.18f, 0.075f, 0.065f, 4)
            paint(0x9FB07A); tube(-0.2f, 0.7f, 0.18f, -0.15f, 0.64f, 0.42f, 0.05f, 0.06f, 4, capStart = false)
        }
        paint(0xA9BA82); ball(0.01f, 0.98f, 0.06f, 0.155f, 0.17f, 0.155f, 6, 4)
        paint(0x5A443E); ball(0f, 1.0f, 0.03f, 0.165f, 0.17f, 0.16f, 6, 2, from = 0.25f)
        paint(0xFFE14A, glow = true)
        box(0.065f, 0.985f, 0.195f, 0.05f, 0.04f, 0.04f)
        box(-0.055f, 0.985f, 0.195f, 0.05f, 0.04f, 0.04f)
    }

    /** What a zombie looks like from far away. */
    fun farZombie() = model {
        paint(0x534E5E)
        limb(0.44f, 0.6f) { box(0.1f, 0f, 0f, 0.15f, 0.44f, 0.15f) }
        limb(0.44f, -0.6f) { box(-0.1f, 0f, 0f, 0.15f, 0.44f, 0.15f) }
        paint(0xFFFFFF, tint = 1f); box(0f, 0.4f, 0.02f, 0.32f, 0.42f, 0.22f, 1.24f)
        paint(0x9FB07A); box(0.18f, 0.67f, 0.24f, 0.11f, 0.11f, 0.42f); box(-0.18f, 0.63f, 0.22f, 0.11f, 0.11f, 0.42f)
        paint(0x9AAB77); box(0f, 0.84f, 0.05f, 0.27f, 0.22f, 0.27f)
        paint(0x6B5148); box(0f, 1.04f, 0.0f, 0.28f, 0.11f, 0.24f, 0.7f)
    }

    /** Worn on top of a zombie. */
    fun armour() = model {
        paint(0xAEB9CC); ball(0f, 1.0f, 0.05f, 0.2f, 0.21f, 0.2f, 7, 3, from = -0.1f)
        paint(0xD9574A); box(0f, 1.18f, 0.03f, 0.05f, 0.11f, 0.26f)
        paint(0x8C97AD); box(0f, 0.46f, 0.02f, 0.38f, 0.36f, 0.29f, 1.16f)
        paint(0x7A3B34); at(-0.14f, 0.3f, 0.44f, pitch = -6f) { box(0f, 0f, 0f, 0.42f, 0.56f, 0.06f, 1.05f, 1f) }
        paint(0xC9D2E2); at(-0.14f, 0.5f, 0.48f, pitch = -6f) { box(0f, 0f, 0f, 0.14f, 0.16f, 0.05f, 0.7f) }
    }

    fun boss() = model {
        limb(1.5f, 0.3f) {
            paint(0x57404A); tube(0.5f, 1.5f, 0f, 0.55f, 0.3f, 0f, 0.38f, 0.3f, 7)
            paint(0xFFFFFF, tint = 1f); box(0.55f, 0f, 0.1f, 0.66f, 0.42f, 0.95f, 0.8f); ball(0.54f, 0.85f, 0.16f, 0.32f, 0.3f, 0.3f, 7, 4)
        }
        limb(1.5f, -0.3f) {
            paint(0x57404A); tube(-0.5f, 1.5f, 0f, -0.55f, 0.3f, 0f, 0.38f, 0.3f, 7)
            paint(0xFFFFFF, tint = 1f); box(-0.55f, 0f, 0.1f, 0.66f, 0.42f, 0.95f, 0.8f); ball(-0.54f, 0.85f, 0.16f, 0.32f, 0.3f, 0.3f, 7, 4)
        }
        paint(0x6E4B4F); ball(0f, 2.2f, 0f, 1.0f, 1.0f, 0.75f, 10, 6)
        paint(0xFFFFFF, tint = 1f); box(0f, 2.15f, 0.12f, 1.55f, 0.85f, 1.15f, 1.2f, 0.95f)
        paint(0xE8C15A); box(0f, 2.36f, 0.68f, 0.5f, 0.5f, 0.16f, 0.6f); box(0f, 1.38f, 0.05f, 1.7f, 0.22f, 1.4f)
        paint(0x8A2F3A); box(0f, 0.75f, 0.66f, 0.62f, 0.72f, 0.1f, 1.2f, 1f); box(0f, 0.9f, -0.72f, 1.5f, 1.9f, 0.1f, 0.9f, 1f)
        for (s in listOf(1f, -1f)) {
            paint(0xFFFFFF, tint = 1f); ball(1.12f * s, 2.86f, 0f, 0.5f, 0.42f, 0.5f, 8, 4, from = -0.3f)
            paint(0xF1E6CB); tube(1.2f * s, 3.15f, 0f, 1.42f * s, 3.62f, 0f, 0.12f, 0f, 5)
        }
        limb(2.7f, 0.28f) {
            paint(0x8A6660); tube(1.2f, 2.7f, 0f, 1.35f, 1.75f, 0.35f, 0.27f, 0.23f, 7); tube(1.35f, 1.75f, 0.35f, 1.2f, 1.45f, 1.0f, 0.24f, 0.26f, 7)
            paint(0x5A3B24); tube(1.2f, 0.7f, 1.02f, 1.2f, 3.0f, 1.12f, 0.09f, sides = 6)
            paint(0x8D94A5); box(1.2f, 2.8f, 1.12f, 1.2f, 0.72f, 0.72f)
            paint(0xE8C15A); box(1.2f, 2.78f, 1.12f, 0.24f, 0.78f, 0.78f)
        }
        limb(2.7f, -0.28f) {
            paint(0x8A6660); tube(-1.2f, 2.7f, 0f, -1.42f, 1.8f, 0.3f, 0.27f, 0.23f, 7); tube(-1.42f, 1.8f, 0.3f, -1.2f, 1.35f, 0.8f, 0.24f, 0.26f, 7)
            ball(-1.18f, 1.3f, 0.88f, 0.3f, sides = 7, rings = 4)
        }
        paint(0x9A736A); ball(0f, 3.2f, 0.2f, 0.42f, 0.45f, 0.42f, 9, 6)
        paint(0xFFFFFF, tint = 1f); ball(0f, 3.28f, 0.15f, 0.5f, 0.52f, 0.5f, 9, 4, from = 0f)
        paint(0xE8C15A); box(0f, 3.26f, 0.5f, 0.86f, 0.13f, 0.32f)
        for (s in listOf(1f, -1f)) {
            paint(0xF1E6CB); tube(0.42f * s, 3.45f, 0.15f, 0.82f * s, 3.7f, 0.2f, 0.15f, 0.1f, 6); tube(0.82f * s, 3.7f, 0.2f, 0.9f * s, 4.15f, 0.25f, 0.1f, 0f, 6)
            paint(0xFF5A2A, glow = true); box(0.16f * s, 3.12f, 0.6f, 0.14f, 0.08f, 0.06f)
        }
    }

    fun mech() = model {
        for (s in listOf(1f, -1f)) limb(1.2f, 0.4f * s) {
            paint(0x3B3F4C); tube(0.42f * s, 1.2f, 0f, 0.5f * s, 0.7f, 0.12f, 0.15f, sides = 6); tube(0.5f * s, 0.7f, 0.12f, 0.5f * s, 0.18f, -0.02f, 0.13f, 0.16f, 6)
            paint(0xF2B51D); box(0.5f * s, 0.42f, 0.06f, 0.34f, 0.42f, 0.36f, 0.8f); box(0.5f * s, 0f, -0.08f, 0.44f, 0.2f, 0.76f, 0.75f)
        }
        paint(0x3B3F4C); box(0f, 1.05f, 0f, 0.7f, 0.26f, 0.55f)
        paint(0xFFC52B); box(0f, 1.26f, 0f, 1.05f, 0.62f, 0.86f, 1.12f); box(0f, 1.88f, 0f, 1.16f, 0.24f, 0.95f, 0.7f)
        paint(0xD98F12); box(0f, 1.3f, 0.5f, 0.7f, 0.5f, 0.22f, 0.8f)
        paint(0x262A36); box(0f, 1.42f, -0.5f, 0.72f, 0.36f, 0.1f)
        paint(0xFF4B3A, glow = true); box(0f, 1.52f, -0.56f, 0.4f, 0.15f, 0.06f); box(0f, 1.5f, 0.62f, 0.3f, 0.16f, 0.05f)
        for (s in listOf(1f, -1f)) {
            paint(0xF2B51D); ball(0.78f * s, 1.68f, 0f, 0.27f, sides = 7, rings = 4)
            paint(0x3B3F4C); box(0.86f * s, 1.2f, -0.2f, 0.3f, 0.34f, 0.8f)
            paint(0x8D94A5)
            for (b in 0..2) tube((0.77f + 0.09f * b) * s, 1.37f, -0.55f, (0.77f + 0.09f * b) * s, 1.37f, -1.05f, 0.045f, sides = 5)
            paint(0x3B3F4C); tube(0.36f * s, 2.1f, 0.1f, 0.4f * s, 2.42f, 0.1f, 0.03f, sides = 4)
            paint(0xFFE36B, glow = true); ball(0.4f * s, 2.47f, 0.1f, 0.09f, sides = 6, rings = 3)
        }
    }

    /** Drawn see-through around the mech. */
    fun ice() = model {
        paint(0xBFE9FF); box(0f, 0f, 0f, 1.96f, 2.35f, 1.7f, 0.96f)
        // Bright edges, so the block reads as a solid lump from far away.
        paint(0xFFFFFF, glow = true)
        for (s in listOf(1f, -1f)) {
            box(0.95f * s, 0f, 0.83f, 0.09f, 2.35f, 0.09f); box(0f, 0f, 0.4f + 0.45f * s, 1.96f, 0.08f, 0.08f)
            box(0f, 2.3f, 0.02f + 0.8f * s, 1.92f, 0.08f, 0.08f); box(0.92f * s, 2.3f, 0.02f, 0.08f, 0.08f, 1.6f)
        }
        paint(0xE6F7FF)
        at(-0.7f, 2.2f, 0.4f, roll = 14f) { tube(0f, 0f, 0f, 0f, 0.55f, 0f, 0.3f, 0f, 5) }
        at(0.62f, 2.2f, 0.25f, roll = -18f) { tube(0f, 0f, 0f, 0f, 0.75f, 0f, 0.34f, 0f, 5) }
        at(0.05f, 2.25f, -0.4f, pitch = -10f) { tube(0f, 0f, 0f, 0f, 0.45f, 0f, 0.36f, 0f, 5) }
        for (s in listOf(1f, -1f)) at(0.9f * s, 0f, 0.8f, roll = -12f * s) { tube(0f, 0f, 0f, 0f, 0.7f, 0f, 0.3f, 0f, 5) }
    }

    /** The whole card takes the tint. The number is drawn on it separately. */
    fun card() = model {
        paint(0xFFFFFF, tint = 1f, glow = true); box(0f, 0.16f, 0f, CARD_WIDTH - 0.16f, 0.98f, 0.07f)
        paint(0xFFFFFF, tint = 0.55f, glow = true); box(0f, 1.1f, 0f, CARD_WIDTH, 0.1f, 0.13f); box(0f, 0.1f, 0f, CARD_WIDTH, 0.08f, 0.12f)
        paint(0xBFC8E0, tint = 1f)
        for (s in listOf(1f, -1f)) {
            tube(s * CARD_WIDTH / 2, 0f, 0f, s * CARD_WIDTH / 2, 1.24f, 0f, 0.075f, sides = 6)
        }
    }

    fun gatePost() = model {
        paint(0x6A6F80); tube(0f, 0f, 0f, 0f, 0.22f, 0f, 0.2f, 0.17f, 8)
        paint(0xC7CDDA); tube(0f, 0.22f, 0f, 0f, 1f, 0f, 0.12f, 0.11f, 8)
        paint(0x6A6F80); tube(0f, 1f, 0f, 0f, 1.07f, 0f, 0.17f, 0.17f, 8)
        paint(0xE8C15A); ball(0f, 1.12f, 0f, 0.1f, sides = 8, rings = 4)
    }

    /** Railings on both sides and the kerbs between the lanes, for the whole bridge. */
    fun railings() = model {
        val step = 4f
        var depth = NEAR_END
        while (depth < FAR_END) {
            for (side in listOf(1f, -1f)) {
                val slope = Bridge.halfWidth(depth + step) - Bridge.halfWidth(depth)
                val yaw = -side * atan2(slope, step) * 180f / PI.toFloat()
                val length = hypot(slope, step)
                val kerbX = side * (Bridge.halfWidth(depth) + slope / 2)
                val railX = kerbX + side * RAIL_GAP
                at(railX - side * slope / 2, 0f, -depth) {
                    paint(0xFFFFFF, tint = 1f); box(0f, -1.6f, 0f, 0.3f, 2.5f, 0.3f, 0.9f)
                    paint(0xBDBDBD, tint = 1f); box(0f, 0.9f, 0f, 0.42f, 0.12f, 0.42f)
                }
                at(railX, 0f, -depth - step / 2, yaw = yaw) {
                    paint(0xE6E6E6, tint = 1f); box(0f, 0.56f, 0f, 0.13f, 0.18f, length)
                    paint(0xCFCFCF, tint = 1f); box(0f, 0.16f, 0f, 0.11f, 0.13f, length); box(0f, -0.5f, 0f, 0.5f, 0.52f, length)
                }
                at(kerbX, 0f, -depth - step / 2, yaw = yaw) {
                    paint(0xF4F4F4, tint = 0.6f); box(0f, 0f, 0f, 0.16f, 0.1f, length, 0.7f, 1f)
                }
            }
            depth += step
        }
    }

    fun buoy() = model {
        paint(0xE2473C); tube(0f, -0.2f, 0f, 0f, 0.5f, 0f, 0.55f, 0.42f, 9)
        paint(0xF5F1E6); tube(0f, 0.5f, 0f, 0f, 0.85f, 0f, 0.42f, 0.3f, 9)
        paint(0xE2473C); tube(0f, 0.85f, 0f, 0f, 1.3f, 0f, 0.3f, 0.12f, 9)
        paint(0xFFE36B, glow = true); ball(0f, 1.4f, 0f, 0.14f, sides = 6, rings = 4)
    }

    fun cactus() = model {
        paint(0x4E8A4B); tube(0f, -0.2f, 0f, 0f, 1.9f, 0f, 0.3f, 0.26f, 8); ball(0f, 1.9f, 0f, 0.26f, sides = 8, rings = 4)
        tube(0.2f, 0.8f, 0f, 0.7f, 0.95f, 0f, 0.15f, sides = 6); tube(0.7f, 0.9f, 0f, 0.72f, 1.5f, 0f, 0.16f, 0.13f, 6)
        tube(-0.2f, 1.1f, 0f, -0.6f, 1.2f, 0f, 0.13f, sides = 6); tube(-0.6f, 1.15f, 0f, -0.62f, 1.6f, 0f, 0.14f, 0.11f, 6)
        paint(0xF06C8A); ball(0f, 2.16f, 0f, 0.12f, sides = 6, rings = 3)
    }

    fun iceberg() = model {
        paint(0xDDF1FF); box(0f, -0.4f, 0f, 2.4f, 1.0f, 1.9f, 0.7f)
        paint(0xF6FCFF); at(-0.25f, 0.5f, 0.1f, yaw = 25f, roll = 8f) { box(0f, 0f, 0f, 1.2f, 1.1f, 1.0f, 0.3f) }
        paint(0xA9D6F5); at(0.65f, 0.3f, -0.2f, yaw = -15f, roll = -12f) { box(0f, 0f, 0f, 0.7f, 0.8f, 0.7f, 0.25f) }
    }

    const val CARD_WIDTH = 1.7f

    /** How much of the bridge is built, behind the squad and into the distance. */
    const val NEAR_END = -14f
    const val FAR_END = 82f

    /** Distance from a kerb to the railing: the width of a side lane. */
    const val RAIL_GAP = 2.1f

    fun all(): Map<String, ModelData> = mapOf(
        "soldier" to soldier(), "zombie" to zombie(), "far zombie" to farZombie(), "armour" to armour(), "boss" to boss(),
        "mech" to mech(), "ice" to ice(), "card" to card(), "gate post" to gatePost(), "railings" to railings(),
        "buoy" to buoy(), "cactus" to cactus(), "iceberg" to iceberg(),
    )
}
