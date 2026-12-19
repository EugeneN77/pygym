package com.example.ironlotus

class CharacterSpec(
    val name: String,
    val moves: Map<MoveKey, Move>,
    val special: Move? = null,
    val walk: Float = 1f,
    val backWalk: Float = 0.75f,
    val jumpVy: Float = 4f,
    val jumpVx: Float = 1.4f,
    val power: Float = 1f,
) {
    fun moveFor(btn: Btn, stick: Stick): Move? = moves[MoveKey(btn, stick)]
}

object Roster {
    /** The standard move set every fighter starts from. */
    val BASIC: Map<MoveKey, Move> = mapOf(
        MoveKey(Btn.PUNCH, Stick.NEUTRAL) to Move(Pose.PUNCH_MID, Zone.MID, 4, 3, 8, 18f, 6, 100),
        MoveKey(Btn.PUNCH, Stick.FORWARD) to Move(Pose.PUNCH_HIGH, Zone.HIGH, 6, 3, 10, 17f, 8, 100),
        MoveKey(Btn.PUNCH, Stick.DOWN) to Move(Pose.PUNCH_LOW, Zone.LOW, 4, 3, 8, 16f, 5, 100, crouch = true),
        MoveKey(Btn.PUNCH, Stick.AIR) to Move(Pose.AIR_PUNCH, Zone.AIR, 3, 8, 2, 16f, 7, 100, height = 20f, span = 10f, air = true),
        MoveKey(Btn.KICK, Stick.NEUTRAL) to Move(Pose.KICK_MID, Zone.MID, 7, 4, 12, 24f, 9, 200),
        MoveKey(Btn.KICK, Stick.FORWARD) to Move(Pose.KICK_HIGH, Zone.HIGH, 9, 4, 14, 25f, 11, 200),
        MoveKey(Btn.KICK, Stick.DOWN) to Move(Pose.SWEEP, Zone.LOW, 8, 4, 14, 26f, 8, 200, crouch = true, knockdown = true),
        MoveKey(Btn.KICK, Stick.AIR) to Move(Pose.FLY_KICK, Zone.AIR, 3, 12, 0, 22f, 12, 300, height = 12f, span = 10f, air = true),
    )

    val KAI = CharacterSpec("KAI", BASIC)
}
