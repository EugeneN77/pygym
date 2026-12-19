package com.example.ironlotus

import kotlin.math.abs
import kotlin.random.Random

/** How an opponent behaves; chances are 0..1 per decision. */
data class AiProfile(
    /** Frames between decisions. */
    val think: Int,
    val aggression: Float,
    /** Preferred fighting distance. */
    val range: Float,
    val blockChance: Float,
    val specialChance: Float,
    val jumpChance: Float,
    val attackChance: Float,
) {
    /** The same opponent on a later loop of the ladder. */
    fun harder(level: Int): AiProfile {
        if (level <= 0) return this
        return copy(
            think = (think - 2 * level).coerceAtLeast(4),
            aggression = (aggression + 0.1f * level).coerceAtMost(1f),
            blockChance = (blockChance + 0.12f * level).coerceAtMost(0.85f),
            specialChance = (specialChance + 0.05f * level).coerceAtMost(0.8f),
            attackChance = (attackChance + 0.1f * level).coerceAtMost(1f),
        )
    }

    companion object {
        val DEFAULT = AiProfile(think = 14, aggression = 0.6f, range = 26f, blockChance = 0.3f,
            specialChance = 0.3f, jumpChance = 0.08f, attackChance = 0.5f)
    }
}

/** Drives a fighter by producing [Input]s under the same rules as the player. */
class Ai(val profile: AiProfile, private val rng: Random) {
    private var plan = Input.NONE
    private var wait = 0
    private var last = Input.NONE
    private var airKick = false
    private var seenMove: Move? = null
    private var seenTimer = Int.MAX_VALUE
    private val seenShots = HashSet<Projectile>()
    private var guarding = false
    private var parryTry = false

    fun input(self: Fighter, foe: Fighter, match: Match): Input {
        val out = decide(self, foe, match)
        val safe = out.copy(
            punch = out.punch && !last.punch,
            kick = out.kick && !last.kick,
            special = out.special && !last.special,
        )
        last = safe
        return safe
    }

    private fun chance(p: Float) = rng.nextFloat() < p

    private fun decide(self: Fighter, foe: Fighter, match: Match): Input {
        val toFoe = if (foe.x >= self.x) 1 else -1
        val dist = abs(foe.x - self.x)
        if (match.result != null) return Input.NONE

        val zone = incoming(self, foe, match, dist)
        if (zone != null) {
            if (parryTry) {
                parryTry = false
                return Input(special = true)
            }
            if (guarding) {
                wait = 0
                return Input(h = -toFoe, v = if (zone == Zone.LOW) -1 else 0)
            }
            // Holding back would guard, so a fighter that chose not to guard stops retreating.
            if (last.h == -toFoe) plan = plan.copy(h = 0)
            if (plan.h == -toFoe) plan = plan.copy(h = 0)
        }

        if (self.state == FState.JUMP) {
            if (!airKick && dist < 44f) {
                airKick = true
                return Input(kick = true)
            }
            return Input.NONE
        }
        if (!self.airborne) airKick = false
        val free = self.state == FState.IDLE || self.state == FState.WALK ||
            self.state == FState.CROUCH || self.state == FState.GUARD
        if (!free) return Input.NONE
        if (--wait > 0) return plan
        wait = profile.think + rng.nextInt(profile.think / 2 + 1)

        if (foe.state == FState.DOWN || foe.state == FState.KO) {
            plan = if (dist < profile.range + 20f) Input(h = -toFoe) else Input.NONE
            return plan
        }
        special(self, dist, toFoe)?.let {
            if (chance(profile.specialChance)) {
                plan = Input.NONE
                return it
            }
        }
        val reachable = attacks(self, dist)
        if (reachable.isNotEmpty() && chance(profile.attackChance)) {
            plan = Input.NONE
            return reachable[rng.nextInt(reachable.size)]
        }
        plan = when {
            dist > profile.range -> when {
                dist < 90f && chance(profile.jumpChance) -> Input(h = toFoe, v = 1)
                chance(profile.aggression) -> Input(h = toFoe)
                else -> Input.NONE
            }
            chance(profile.jumpChance) -> Input(h = if (chance(0.5f)) toFoe else 0, v = 1)
            reachable.isEmpty() -> Input(h = toFoe)
            chance(0.25f) -> Input(h = -toFoe)
            else -> Input.NONE
        }
        return plan
    }

    /** The zone of a strike or shot about to reach [self], deciding once per attack whether to guard. */
    private fun incoming(self: Fighter, foe: Fighter, match: Match, dist: Float): Zone? {
        val m = foe.move
        if (foe.state == FState.ATTACK && m != null && m.shot == null && m.reach > 0f) {
            if (m !== seenMove || foe.timer < seenTimer) {
                seenMove = m
                roll(self)
            }
            seenTimer = foe.timer
            if (foe.timer < m.startup + m.active && dist < m.reach + 30f) return m.zone
            return null
        }
        seenMove = null
        seenTimer = Int.MAX_VALUE
        val shot = match.projectiles.firstOrNull { p ->
            p.owner === foe && (self.x - p.x) * p.dir > -BODY_HALF && abs(self.x - p.x) < 100f
        } ?: return null
        if (seenShots.add(shot)) {
            seenShots.retainAll(match.projectiles.toSet())
            roll(self)
            parryTry = false
        }
        return shot.move.zone
    }

    private fun roll(self: Fighter) {
        parryTry = self.spec.specials.values.any { it.parry } && chance(profile.specialChance)
        guarding = chance(profile.blockChance)
    }

    /** A special that suits [dist], as the input that performs it. */
    private fun special(self: Fighter, dist: Float, toFoe: Int): Input? {
        val options = self.spec.specials.entries.filter { (_, m) ->
            when {
                m.parry -> false
                m.shot != null -> dist > 50f
                m.teleport -> dist > 70f
                m.launch > 0f -> dist in 35f..80f
                m.lunge > 0f && m.reach > 0f && !m.knockdown -> dist < 40f
                m.lunge > 0f -> dist in 26f..62f
                else -> dist < 30f
            }
        }
        if (options.isEmpty()) return null
        val stick = options[rng.nextInt(options.size)].key
        return Input(
            h = if (stick == Stick.FORWARD) toFoe else 0,
            v = if (stick == Stick.DOWN) -1 else 0,
            special = true,
        )
    }

    /** Ground attacks that reach [dist], as the inputs that perform them. */
    private fun attacks(self: Fighter, dist: Float): List<Input> {
        val toFoe = self.facing
        val out = ArrayList<Input>(6)
        for ((key, m) in self.spec.moves) {
            if (key.stick == Stick.AIR || m.reach + BODY_HALF - 1f < dist) continue
            out += Input(
                h = if (key.stick == Stick.FORWARD) toFoe else 0,
                v = if (key.stick == Stick.DOWN) -1 else 0,
                punch = key.btn == Btn.PUNCH,
                kick = key.btn == Btn.KICK,
            )
        }
        return out
    }
}
