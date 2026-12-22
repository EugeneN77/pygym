package bridgehold.rules

import kotlin.random.Random

enum class Result { PLAYING, WON, LOST }

/**
 * One level being played. Set [targetU] to where the finger wants the squad, then call [step]
 * sixty times a second. The same level, seed and finger movements always play out the same way.
 */
class Battle(val spec: LevelSpec, seed: Int = spec.number) {
    var targetU = 0f
    val squad = Squad(spec.startSquad)
    val horde = Horde(spec, Random(seed))
    val gates = spec.gates.mapIndexed { i, multiplier -> Gate(multiplier, Bridge.GATE_DEPTHS[i]) }
    val bullets = Bullets(gates)
    val lanes = SideLanes(spec)
    val boss = if (spec.bossHealth > 0) Boss(spec.bossHealth, spec.hordeSpeed * BOSS_PACE, bossStart()) else null
    val events = Events()
    var result = Result.PLAYING
        private set
    var seconds = 0f
        private set

    private var untilVolley = 0.3f
    private var untilMechVolley = 0.3f
    private var bossDeathReported = false

    /** Far enough back that the quicker boss steps onto the bridge just after the last row. */
    private fun bossStart(): Float {
        val tail = horde.tailDepth
        return if (tail <= Bridge.FAR_DEPTH) tail else Bridge.FAR_DEPTH + (tail - Bridge.FAR_DEPTH) * BOSS_PACE
    }

    init {
        for (gate in gates) gate.lit = nearestEnemy() >= gate.depth
    }

    /** One to three when won, otherwise zero. */
    val stars: Int
        get() = when {
            result != Result.WON -> 0
            squad.count >= spec.threeStars -> 3
            squad.count >= spec.twoStars -> 2
            else -> 1
        }

    /** How much of the level is beaten, 0 to 1. */
    val progress: Float
        get() {
            val zombies = 1f - (horde.size + horde.waiting) / horde.total.toFloat()
            val boss = boss ?: return zombies.coerceIn(0f, 1f)
            return (0.8f * zombies + 0.2f * (1f - boss.shownHealth / boss.fullHealth.toFloat())).coerceIn(0f, 1f)
        }

    fun step() {
        events.clear()
        if (result != Result.PLAYING) return
        seconds += STEP
        squad.slideTo(targetU)
        fire()
        bullets.fly(horde, boss, lanes.ice, events)
        lanes.move(squad, events)
        horde.walk(squad, events)
        if (boss != null && boss.alive) boss.act(squad, events)
        updateGates()
        updateResult()
    }

    private fun fire() {
        untilVolley -= STEP
        if (untilVolley <= 0f) {
            untilVolley += VOLLEY_SECONDS
            val volley = bullets.newVolley()
            val columns = squad.columns
            for (column in 0 until columns) {
                bullets.add(
                    squad.columnU(column), 0.5f, squad.count / columns.toFloat(),
                    Squad.COLUMN_U / 2, columns, volley,
                )
            }
            events.add(EventKind.VOLLEY, squad.u, 0f, columns.toFloat())
        }

        if (lanes.mechSeconds <= 0f) return
        lanes.mechSeconds -= STEP
        untilMechVolley -= STEP
        if (untilMechVolley <= 0f) {
            untilMechVolley += VOLLEY_SECONDS
            val volley = bullets.newVolley()
            for (barrel in 0 until MECH_BARRELS) {
                bullets.add(
                    MECH_U + (barrel - (MECH_BARRELS - 1) / 2f) * 0.12f, 2f,
                    squad.count * MECH_POWER / MECH_BARRELS, 0.1f, MECH_BARRELS, volley,
                )
            }
            events.add(EventKind.MECH_VOLLEY, MECH_U, 2f)
        }
    }

    private fun nearestEnemy(): Float {
        val boss = boss
        return if (boss != null && boss.alive) minOf(horde.front, boss.depth) else horde.front
    }

    private fun updateGates() {
        if (gates.isEmpty()) return
        val nearest = nearestEnemy()
        for (g in gates.indices) {
            val gate = gates[g]
            val lit = nearest >= gate.depth
            if (lit != gate.lit) {
                gate.lit = lit
                events.add(if (lit) EventKind.GATE_LIT else EventKind.GATE_DARK, 0f, gate.depth, g.toFloat())
            }
        }
    }

    private fun updateResult() {
        if (boss != null && !boss.alive && !bossDeathReported) {
            bossDeathReported = true
            events.add(EventKind.BOSS_DIED, boss.u, boss.depth)
        }
        if (squad.count == 0) {
            result = Result.LOST
            events.add(EventKind.LOST)
        } else if (horde.size == 0 && horde.waiting == 0 && boss?.alive != true) {
            result = Result.WON
            events.add(EventKind.WON)
        }
    }

    companion object {
        /** Seconds per [step]. */
        const val STEP = 1f / 60f
        const val VOLLEY_SECONDS = 0.45f

        /** The boss walks this many times faster than the horde. */
        private const val BOSS_PACE = 1.7f

        /** Where the freed mech stands. */
        const val MECH_U = 0.6f
        private const val MECH_BARRELS = 4
        private const val MECH_POWER = 1.5f
    }
}
