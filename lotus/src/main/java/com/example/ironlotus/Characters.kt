package com.example.ironlotus

class CharacterSpec(
    val name: String,
    val moves: Map<MoveKey, Move>,
    val specials: Map<Stick, Move> = emptyMap(),
    val walk: Float = 1f,
    val backWalk: Float = 0.75f,
    val jumpVy: Float = 4f,
    val jumpVx: Float = 1.4f,
    val power: Float = 1f,
    val ai: AiProfile = AiProfile.DEFAULT,
) {
    fun moveFor(btn: Btn, stick: Stick): Move? = moves[MoveKey(btn, stick)]
    fun specialFor(stick: Stick): Move? = specials[stick] ?: specials[Stick.NEUTRAL]

    /** This fighter on loop [loop] of the ladder: hits harder and thinks faster. */
    fun harder(loop: Int): CharacterSpec = if (loop <= 0) this else CharacterSpec(
        name, moves, specials, walk, backWalk, jumpVy, jumpVx, power * (1f + 0.15f * loop), ai.harder(loop),
    )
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

    /** The basic set with longer punches ([punchReach]) and slower or faster startup ([startup]). */
    private fun tweak(punchReach: Float = 0f, kickStartup: Int = 0, startup: Int = 0) = BASIC.mapValues { (k, m) ->
        val extra = startup + if (k.btn == Btn.KICK) kickStartup else 0
        m.copy(
            reach = if (k.btn == Btn.PUNCH) m.reach + punchReach else m.reach,
            startup = (m.startup + extra).coerceAtLeast(2),
        )
    }

    /** River's answer to a parried strike. */
    val COUNTER = Move(Pose.PALM, Zone.MID, 0, 4, 14, 20f, 12, 0)

    val RIVER = CharacterSpec(
        "RIVER", tweak(startup = 1),
        specials = mapOf(
            Stick.NEUTRAL to Move(Pose.PARRY, Zone.MID, 2, 20, 12, 0f, 12, 0, parry = true),
            Stick.FORWARD to Move(Pose.PALM, Zone.MID, 10, 5, 16, 22f, 12, 0, lunge = 0.8f, knockdown = true),
        ),
        walk = 0.7f, backWalk = 0.6f,
        ai = AiProfile(think = 18, aggression = 0.55f, range = 26f, blockChance = 0.35f,
            specialChance = 0.45f, jumpChance = 0.04f, attackChance = 0.5f),
    )

    val SPARK = CharacterSpec(
        "SPARK", tweak(kickStartup = -1),
        specials = mapOf(
            Stick.NEUTRAL to Move(Pose.KNEE, Zone.AIR, 4, 16, 0, 16f, 12, 0, height = 14f, span = 10f,
                air = true, knockdown = true, lunge = 2.4f, launch = 3.2f),
        ),
        walk = 1.4f, backWalk = 1.1f, jumpVx = 1.8f, power = 0.9f,
        ai = AiProfile(think = 10, aggression = 0.8f, range = 30f, blockChance = 0.25f,
            specialChance = 0.3f, jumpChance = 0.2f, attackChance = 0.6f),
    )

    val TETSU = CharacterSpec(
        "TETSU", tweak(punchReach = 7f),
        specials = mapOf(
            Stick.NEUTRAL to Move(Pose.LUNGE, Zone.MID, 8, 8, 16, 22f, 14, 0, lunge = 2.6f, knockdown = true),
        ),
        walk = 0.9f, power = 1.1f,
        ai = AiProfile(think = 12, aggression = 0.7f, range = 32f, blockChance = 0.35f,
            specialChance = 0.35f, jumpChance = 0.08f, attackChance = 0.6f),
    )

    val HOLLOW = CharacterSpec(
        "HOLLOW", tweak(startup = 1),
        specials = mapOf(
            Stick.NEUTRAL to Move(Pose.THROW, Zone.HIGH, 14, 1, 20, 0f, 10, 0, shot = Shot(2.6f, 34f, 0)),
            Stick.DOWN to Move(Pose.THROW, Zone.LOW, 14, 1, 20, 0f, 10, 0, shot = Shot(2.6f, 8f, 0)),
        ),
        walk = 0.6f, backWalk = 0.5f, jumpVy = 3.4f, jumpVx = 1f, power = 1.3f,
        ai = AiProfile(think = 16, aggression = 0.45f, range = 28f, blockChance = 0.4f,
            specialChance = 0.5f, jumpChance = 0.03f, attackChance = 0.55f),
    )

    val MASTER = CharacterSpec(
        "MASTER", BASIC,
        specials = mapOf(
            Stick.NEUTRAL to Move(Pose.CHI, Zone.HIGH, 12, 1, 18, 0f, 12, 0, shot = Shot(3.2f, 34f, 1)),
            Stick.DOWN to Move(Pose.CHI, Zone.LOW, 12, 1, 18, 0f, 12, 0, shot = Shot(3.2f, 8f, 1)),
            Stick.FORWARD to Move(Pose.VANISH, Zone.MID, 12, 2, 10, 0f, 0, 0, teleport = true),
        ),
        power = 1.2f,
        ai = AiProfile(think = 9, aggression = 0.7f, range = 28f, blockChance = 0.55f,
            specialChance = 0.4f, jumpChance = 0.1f, attackChance = 0.65f),
    )

    val opponents: List<CharacterSpec> = listOf(RIVER, SPARK, TETSU, HOLLOW, MASTER)
}
