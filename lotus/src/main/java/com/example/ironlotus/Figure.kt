package com.example.ironlotus

import kotlin.math.roundToInt

enum class Accessory { HEADBAND, BEARD, SPIKES, CLAWS, MASK, BALD_BEARD }

/** Colours and trimmings for one fighter. */
data class Look(
    val gi: Int,
    val giDark: Int,
    val pants: Int,
    val pantsDark: Int,
    val belt: Int,
    val skin: Int,
    val hair: Int,
    val accent: Int,
    val acc: Accessory,
    val scale: Float = 1f,
    val sleeveless: Boolean = false,
)

object Looks {
    private fun c(v: Long) = v.toInt()

    val KAI = Look(c(0xFF2F6FD8), c(0xFF1D4A9A), c(0xFF2A5FC0), c(0xFF1A3F86), c(0xFF151515),
        c(0xFFF0B888), c(0xFF2A1A10), c(0xFFE03030), Accessory.HEADBAND)
    val RIVER = Look(c(0xFF6FC8B8), c(0xFF3F8F84), c(0xFFD8D8D0), c(0xFFA0A098), c(0xFF2F5F58),
        c(0xFFE8B890), c(0xFFF4F4F4), c(0xFFF4F4F4), Accessory.BEARD)
    val SPARK = Look(c(0xFFF2C230), c(0xFFB88A18), c(0xFF303030), c(0xFF1C1C1C), c(0xFFD02828),
        c(0xFFD89868), c(0xFFFF7A20), c(0xFFFF7A20), Accessory.SPIKES, sleeveless = true)
    val TETSU = Look(c(0xFF5A5E66), c(0xFF3A3D44), c(0xFF2E3036), c(0xFF1E2024), c(0xFFB0B4BA),
        c(0xFFC89070), c(0xFF101010), c(0xFFE0E6EE), Accessory.CLAWS)
    val HOLLOW = Look(c(0xFFC0602A), c(0xFF86401C), c(0xFF8A4A22), c(0xFF5E3216), c(0xFFE8C040),
        c(0xFFC08060), c(0xFF3A2A20), c(0xFFF0EEE6), Accessory.MASK, scale = 1.15f)
    val MASTER = Look(c(0xFF7A3CB8), c(0xFF52267E), c(0xFF3A2058), c(0xFF26143A), c(0xFFE8C040),
        c(0xFFE8C0A0), c(0xFFF4F4F4), c(0xFF7FF0FF), Accessory.BALD_BEARD)

    fun of(spec: CharacterSpec): Look = when (spec.name) {
        "RIVER" -> RIVER
        "SPARK" -> SPARK
        "TETSU" -> TETSU
        "HOLLOW" -> HOLLOW
        "MASTER" -> MASTER
        else -> KAI
    }
}

/** Draws a fighter from a [Skeleton] with thick pixel limbs. */
object Figure {
    private const val SHOE = 0xFF141010.toInt()
    private const val EYE = 0xFF101010.toInt()

    fun draw(pix: Pix, look: Look, s: Skeleton, bx: Float, by: Float, facing: Int, frame: Int) {
        val k = look.scale
        fun X(j: Joint) = (bx + facing * s.x(j) * k).roundToInt()
        fun Y(j: Joint) = (by - s.y(j) * k).roundToInt()
        fun limb(a: Joint, b: Joint, t: Int, c: Int) = pix.line(X(a), Y(a), X(b), Y(b), t, c)
        val legT = (4 * k).roundToInt()
        val armT = (3 * k).roundToInt()
        val torsoT = (if (look.acc == Accessory.MASK) 8 else 6) * k
        val skinDark = Pix.mix(look.skin, 0xFF000000.toInt(), 0.25f)
        val armBack = if (look.sleeveless) skinDark else look.giDark
        val armFront = if (look.sleeveless) look.skin else look.gi

        // Far limbs first, darker.
        limb(Joint.HIP, Joint.KNEE_B, legT, look.pantsDark)
        limb(Joint.KNEE_B, Joint.FOOT_B, legT - 1, look.pantsDark)
        pix.fill(X(Joint.FOOT_B) - 1, Y(Joint.FOOT_B) - 1, 3, 2, SHOE)
        limb(Joint.NECK, Joint.ELB_B, armT, armBack)
        limb(Joint.ELB_B, Joint.HAND_B, armT - 1, armBack)
        pix.disc(X(Joint.HAND_B), Y(Joint.HAND_B), 1.2f * k, skinDark)
        clawsAt(pix, look, X(Joint.HAND_B), Y(Joint.HAND_B), facing)

        // Torso and belt.
        limb(Joint.HIP, Joint.NECK, torsoT.roundToInt(), look.gi)
        val hx = X(Joint.HIP)
        val hy = Y(Joint.HIP)
        val bw = torsoT.roundToInt() + 1
        pix.fill(hx - bw / 2, hy - 1, bw, 2, look.belt)
        if (look.acc == Accessory.HEADBAND || look.acc == Accessory.SPIKES) {
            pix.line(hx - facing * 2, hy + 1, hx - facing * 4, hy + 4, 1, look.belt)
        }

        // Near limbs.
        limb(Joint.HIP, Joint.KNEE_F, legT, look.pants)
        limb(Joint.KNEE_F, Joint.FOOT_F, legT - 1, look.pants)
        pix.fill(X(Joint.FOOT_F) - 1, Y(Joint.FOOT_F) - 1, 3, 2, SHOE)
        limb(Joint.NECK, Joint.ELB_F, armT, armFront)
        limb(Joint.ELB_F, Joint.HAND_F, armT - 1, armFront)
        pix.disc(X(Joint.HAND_F), Y(Joint.HAND_F), 1.3f * k, look.skin)
        clawsAt(pix, look, X(Joint.HAND_F), Y(Joint.HAND_F), facing)

        head(pix, look, X(Joint.HEAD), Y(Joint.HEAD), facing, frame, k)
    }

    private fun clawsAt(pix: Pix, look: Look, x: Int, y: Int, facing: Int) {
        if (look.acc != Accessory.CLAWS) return
        for (i in -1..1) pix.line(x + facing, y + i * 2, x + facing * 5, y + i * 2 - 1, 1, look.accent)
    }

    private fun head(pix: Pix, look: Look, x: Int, y: Int, facing: Int, frame: Int, k: Float) {
        val r = HEAD_R * k
        pix.disc(x, y, r, look.skin)
        val ri = r.roundToInt()
        when (look.acc) {
            Accessory.HEADBAND -> {
                hairCap(pix, look.hair, x, y, ri)
                pix.fill(x - ri, y - 2, ri * 2 + 1, 2, look.accent)
                val flap = if ((frame / 6) % 2 == 0) 0 else 1
                pix.line(x - facing * ri, y - 2, x - facing * (ri + 4), y - 1 + flap, 1, look.accent)
                pix.line(x - facing * ri, y - 1, x - facing * (ri + 3), y + 1 + flap, 1, look.accent)
            }
            Accessory.BEARD -> {
                hairCap(pix, look.hair, x, y, ri)
                pix.line(x + facing, y + 2, x + facing * 2, y + 7, 2, look.hair)
                pix.fill(x - facing * ri, y - 1, 2, 4, look.hair)
            }
            Accessory.SPIKES -> {
                hairCap(pix, look.hair, x, y, ri)
                for (i in -1..1) pix.line(x + i * 2 - facing, y - ri, x + i * 3 - facing * 3, y - ri - 3, 1, look.hair)
            }
            Accessory.CLAWS -> {
                hairCap(pix, look.hair, x, y, ri)
                pix.fill(x - facing * (ri + 1), y - 2, 2, 3, look.hair)
            }
            Accessory.MASK -> {
                pix.disc(x + facing, y, r, look.accent)
                pix.fill(x + facing * 1 - 1, y - 1, 2, 1, EYE)
                pix.fill(x + facing * 3 - 1, y - 1, 2, 1, EYE)
                pix.fill(x + facing * 2 - 1, y + 2, 2, 1, 0xFFB02020.toInt())
                return
            }
            Accessory.BALD_BEARD -> {
                pix.fill(x - 1, y - ri, 2, 1, Pix.mix(look.skin, 0xFFFFFFFF.toInt(), 0.4f))
                pix.line(x + facing, y + 2, x + facing * 2, y + 9, 3, look.hair)
                pix.fill(x + facing * 2 - 1, y - 2, 3, 1, look.hair)
            }
        }
        pix[x + facing * (ri - 1), y] = EYE
    }

    private fun hairCap(pix: Pix, c: Int, x: Int, y: Int, r: Int) {
        for (dy in -r..-1) for (dx in -r..r) if (dx * dx + dy * dy <= r * r + r) pix[x + dx, y + dy] = c
    }
}
