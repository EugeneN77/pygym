package com.example.ironlotus

enum class Joint { HIP, KNEE_B, FOOT_B, KNEE_F, FOOT_F, NECK, ELB_B, HAND_B, ELB_F, HAND_F, HEAD }

const val HEAD_R = 4f

/** Joint positions in px: x forward from the feet, y up from the floor. "_B" is the far limb, "_F" the near one. */
class Skeleton(val pts: FloatArray) {
    fun x(j: Joint) = pts[j.ordinal * 2]
    fun y(j: Joint) = pts[j.ordinal * 2 + 1]
    val top: Float get() = y(Joint.HEAD) + HEAD_R
    fun lerp(o: Skeleton, t: Float) = Skeleton(FloatArray(pts.size) { pts[it] + (o.pts[it] - pts[it]) * t })
}

object Poses {
    /** Joints in [Joint] order: HIP, KNEE_B, FOOT_B, KNEE_F, FOOT_F, NECK, ELB_B, HAND_B, ELB_F, HAND_F, HEAD. */
    private fun s(vararg v: Int) = Skeleton(FloatArray(v.size) { v[it].toFloat() })

    private val IDLE = s(0, 20, -5, 10, -8, 0, 5, 10, 7, 0, 1, 34, -2, 27, 4, 30, 7, 29, 12, 33, 2, 40)
    private val IDLE_LOW = s(0, 19, -5, 10, -8, 0, 5, 10, 7, 0, 1, 33, -2, 26, 4, 29, 7, 28, 12, 32, 2, 39)
    private val WALK_A = s(0, 21, -2, 11, -4, 0, 3, 11, 3, 0, 1, 35, -2, 28, 4, 31, 7, 30, 12, 34, 2, 41)
    private val WALK_B = s(0, 20, -6, 10, -10, 0, 6, 10, 9, 0, 1, 34, -2, 27, 4, 30, 7, 29, 12, 33, 2, 40)
    private val CROUCH = s(0, 11, -6, 7, -9, 0, 7, 10, 6, 0, 3, 22, 0, 16, 5, 20, 8, 18, 12, 22, 4, 27)
    private val GUARD = s(-1, 20, -6, 10, -9, 0, 4, 10, 6, 0, -1, 34, 3, 27, 4, 35, 5, 29, 6, 37, 0, 40)
    private val CROUCH_GUARD = s(-1, 11, -7, 7, -10, 0, 6, 10, 5, 0, 1, 22, 4, 16, 5, 24, 6, 18, 7, 26, 2, 27)
    private val JUMP = s(0, 18, -4, 14, -8, 8, 7, 16, 3, 8, 1, 31, -5, 28, -8, 33, 6, 29, 10, 33, 2, 37)

    private val table: Map<Pose, Skeleton> = mapOf(
        Pose.IDLE to IDLE,
        Pose.WALK to WALK_A,
        Pose.CROUCH to CROUCH,
        Pose.GUARD to GUARD,
        Pose.CROUCH_GUARD to CROUCH_GUARD,
        Pose.JUMP to JUMP,
        Pose.PUNCH_MID to s(1, 19, -6, 9, -11, 0, 8, 10, 10, 0, 4, 33, -4, 25, 1, 23, 11, 29, 18, 26, 5, 39),
        Pose.PUNCH_HIGH to s(1, 19, -6, 9, -11, 0, 8, 10, 10, 0, 4, 34, -4, 26, 1, 24, 10, 35, 17, 37, 5, 40),
        Pose.PUNCH_LOW to s(1, 10, -6, 6, -9, 0, 8, 9, 8, 0, 6, 20, 1, 14, 5, 16, 11, 13, 16, 8, 8, 25),
        Pose.AIR_PUNCH to s(0, 18, -4, 13, -8, 8, 6, 14, 2, 7, 3, 30, -4, 27, -7, 30, 10, 24, 16, 19, 4, 36),
        Pose.KICK_MID to s(2, 21, -1, 11, -3, 0, 13, 23, 24, 24, -3, 34, -9, 29, -13, 26, 2, 29, 6, 32, -4, 40),
        Pose.KICK_HIGH to s(4, 22, 1, 11, -1, 0, 14, 30, 25, 36, -3, 34, -9, 29, -13, 26, 2, 29, 5, 32, -5, 39),
        Pose.SWEEP to s(3, 8, -3, 4, -8, 0, 14, 5, 26, 3, -3, 17, -6, 10, -8, 2, 1, 10, 4, 2, -4, 22),
        Pose.FLY_KICK to s(2, 20, -2, 14, -8, 12, 12, 15, 22, 10, -3, 32, -8, 30, -12, 33, 1, 28, 4, 31, -4, 38),
        Pose.HIT to s(-2, 19, -6, 10, -8, 0, 3, 10, 5, 0, -6, 32, -11, 30, -14, 35, -1, 30, 2, 35, -8, 37),
        Pose.DOWN to s(0, 3, 7, 5, 14, 2, 8, 6, 15, 3, -13, 3, -9, 1, -5, 1, -10, 6, -6, 8, -18, 4),
        Pose.KO to s(0, 3, 6, 3, 13, 1, 7, 7, 14, 2, -13, 3, -15, 1, -12, 1, -12, 7, -10, 12, -18, 3),
        Pose.WIN to s(0, 20, -3, 10, -4, 0, 3, 10, 4, 0, 0, 34, -4, 27, -2, 21, 4, 41, 4, 48, 0, 40),
        Pose.PARRY to s(0, 17, -6, 9, -10, 0, 7, 9, 9, 0, 2, 31, 6, 24, 11, 22, 8, 30, 13, 33, 3, 37),
        Pose.PALM to s(2, 18, -6, 9, -12, 0, 10, 9, 12, 0, 6, 31, -2, 24, 2, 22, 13, 29, 21, 28, 7, 37),
        Pose.KNEE to s(0, 17, -3, 10, -9, 8, 12, 16, 4, 7, -2, 30, -7, 27, -10, 31, 3, 25, 7, 28, -3, 36),
        Pose.LUNGE to s(2, 16, -7, 8, -14, 0, 10, 8, 12, 0, 10, 27, 12, 23, 18, 22, 15, 27, 22, 26, 12, 32),
        Pose.THROW to s(0, 20, -6, 10, -10, 0, 6, 10, 8, 0, 3, 34, -5, 27, -8, 23, 9, 37, 15, 38, 3, 40),
        Pose.CHI to s(0, 19, -6, 9, -11, 0, 7, 10, 9, 0, 2, 33, 6, 27, 13, 28, 8, 30, 15, 31, 2, 39),
        Pose.VANISH to GUARD,
    )

    fun of(pose: Pose): Skeleton = table.getValue(pose)

    /** The pose a fighter shows for its current state. */
    fun poseOf(f: Fighter): Pose = when (f.state) {
        FState.IDLE -> Pose.IDLE
        FState.WALK -> Pose.WALK
        FState.CROUCH -> Pose.CROUCH
        FState.GUARD, FState.BLOCKSTUN -> if (f.crouched) Pose.CROUCH_GUARD else Pose.GUARD
        FState.JUMP -> Pose.JUMP
        FState.ATTACK -> f.move?.pose ?: Pose.IDLE
        FState.HITSTUN -> Pose.HIT
        FState.DOWN -> if (f.airborne) Pose.HIT else Pose.DOWN
        FState.KO -> if (f.airborne) Pose.HIT else Pose.KO
        FState.WIN -> Pose.WIN
    }

    /** The animated skeleton for [f]: strikes wind up from the stance and ease back, walking strides. */
    fun forFighter(f: Fighter, frame: Int): Skeleton {
        val pose = poseOf(f)
        val m = f.move
        return when {
            f.state == FState.ATTACK && m != null -> {
                val base = when {
                    m.air -> JUMP
                    m.crouch -> CROUCH
                    else -> IDLE
                }
                val t = f.timer
                val k = when {
                    t < m.startup -> t.toFloat() / m.startup
                    t < m.startup + m.active -> 1f
                    else -> 1f - (t - m.startup - m.active).toFloat() / m.recovery.coerceAtLeast(1)
                }
                base.lerp(of(pose), k.coerceIn(0f, 1f))
            }
            pose == Pose.WALK -> {
                val p = (f.timer % 16) / 8f
                WALK_A.lerp(WALK_B, if (p <= 1f) p else 2f - p)
            }
            pose == Pose.IDLE -> if ((frame / 24) % 2 == 0) IDLE else IDLE_LOW
            else -> of(pose)
        }
    }
}
