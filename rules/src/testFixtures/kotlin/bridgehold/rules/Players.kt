package bridgehold.rules

import kotlin.math.abs
import kotlin.math.pow

/** Decides where to drag the squad. */
interface Player {
    fun targetU(battle: Battle): Float
}

/** Never moves from one spot. */
class ParkedPlayer(private val u: Float) : Player {
    override fun targetU(battle: Battle) = u
}

/**
 * Plays the way the game teaches: grow while the horde is far, shoot when it gets close,
 * and take the ice when there is time. Only looks up every [reactionSeconds].
 */
class SensiblePlayer(private val reactionSeconds: Float = 0.25f) : Player {
    private var target = 0f
    private var nextLook = 0f
    private var defending = false

    override fun targetU(battle: Battle): Float {
        if (battle.seconds >= nextLook) {
            nextLook = battle.seconds + reactionSeconds
            target = decide(battle)
        }
        return target
    }

    private fun decide(battle: Battle): Float {
        val boss = battle.boss?.takeIf { it.alive }
        val front = minOf(battle.horde.front, boss?.depth ?: Float.MAX_VALUE)
        val nearlyClear = battle.horde.size + battle.horde.waiting < 30
        val finishing = nearlyClear && front < Bridge.FAR_DEPTH
        val bossNear = boss != null && boss.depth < 45f
        defending = finishing || bossNear || front < if (defending) CALM_DEPTH else ALARM_DEPTH

        val lanes = battle.lanes
        val bonusComing = lanes.cards.any { it.kind == CardKind.BONUS && it.moving && it.depth > 0f }
        if (bonusComing && front > 6f) return SideLanes.CENTRE
        if (defending) return aim(battle, front)

        val ice = lanes.ice
        if (ice != null) {
            val secondsToBreak = ice.shownHealth / (battle.squad.count / Battle.VOLLEY_SECONDS)
            if (secondsToBreak < 7f) return SideLanes.CENTRE
        }
        if (battle.spec.cardRate <= 0f) return aim(battle, front)
        val danger = lanes.cards.any { it.kind == CardKind.MINUS && it.depth in 0f..(2.5f + 4.5f * reactionSeconds) }
        return if (danger) -0.6f else -SideLanes.CENTRE
    }

    /** Points at the closest enemy, so stragglers get cleaned up. */
    private fun aim(battle: Battle, front: Float): Float {
        val horde = battle.horde
        for (i in 0 until horde.size) if (abs(horde.depth[i] - front) < 0.01f) return horde.u[i].coerceIn(-0.6f, 0.6f)
        return battle.boss?.u ?: 0f
    }

    private companion object {
        /** Starts defending when an enemy is this close: just before the first gate goes grey. */
        const val ALARM_DEPTH = 18f

        /** Goes back to growing once everyone is this far away. */
        const val CALM_DEPTH = 30f
    }
}

/** Plays a level to the end, or until [maxSeconds]. */
fun play(spec: LevelSpec, player: Player, maxSeconds: Float = 240f): Battle {
    val battle = Battle(spec)
    while (battle.result == Result.PLAYING && battle.seconds < maxSeconds) {
        battle.targetU = player.targetU(battle)
        battle.step()
    }
    return battle
}

fun LevelSpec.tougher(factor: Float) =
    copy(waveHealth = waveHealth.map { it * factor }, bossHealth = (bossHealth * factor).toInt())

/** How many times tougher the enemies could be before a sensible player starts losing. */
fun spareToughness(spec: LevelSpec): Double {
    var best = 0.0
    for (i in 0..24) {
        val factor = 1.15.pow(i)
        if (play(spec.tougher(factor.toFloat()), SensiblePlayer()).result != Result.WON) break
        best = factor
    }
    return best
}
