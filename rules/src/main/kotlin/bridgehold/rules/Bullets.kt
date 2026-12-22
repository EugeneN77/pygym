package bridgehold.rules

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

class Gate(val multiplier: Int, val depth: Float) {
    var lit = true
        internal set
}

/**
 * Every bullet in the air. A bullet carries an amount of damage, so a volley can be worth
 * thousands of shots while only a few dozen bullets are drawn.
 */
class Bullets(private val gates: List<Gate>) {
    val u = FloatArray(CAPACITY)
    val depth = FloatArray(CAPACITY)
    val damage = FloatArray(CAPACITY)

    /** How many gates this bullet has passed while they were lit. */
    val boosts = IntArray(CAPACITY)
    var size = 0
        private set

    private val targetU = FloatArray(CAPACITY)
    private val halfU = FloatArray(CAPACITY)
    private val volleySize = IntArray(CAPACITY)
    private val volley = IntArray(CAPACITY)
    private val kills = IntArray(CAPACITY)
    private var nextVolley = 0

    internal fun newVolley(): Int = nextVolley++

    internal fun add(
        u: Float, depth: Float, damage: Float, halfU: Float, volleySize: Int, volley: Int,
        targetU: Float = u, boosts: Int = 0,
    ) {
        if (size == CAPACITY) {
            // Full: keep the damage by adding it to the newest bullet.
            this.damage[size - 1] += damage
            return
        }
        this.u[size] = u
        this.targetU[size] = targetU
        this.depth[size] = depth
        this.damage[size] = damage
        this.halfU[size] = halfU
        this.volleySize[size] = volleySize
        this.volley[size] = volley
        this.boosts[size] = boosts
        kills[size] = if (boosts > 0) KILLS_AFTER_GATE else MAX_KILLS
        size++
    }

    internal fun fly(horde: Horde, boss: Boss?, ice: Ice?, events: Events) {
        horde.sortBySlice()
        for (i in size - 1 downTo 0) {
            val from = depth[i]
            val to = from + SPEED * Battle.STEP
            u[i] += (targetU[i] - u[i]) * 0.12f
            depth[i] = to

            if (ice != null && u[i] > Bridge.LANE_EDGE && to >= ice.depth) {
                ice.hit(damage[i])
                events.add(EventKind.ICE_HIT, u[i], ice.depth, damage[i])
                remove(i)
                continue
            }

            damage[i] = horde.strike(u[i], halfU[i], from, to, damage[i], kills, i, events)
            if (boss != null && boss.alive && damage[i] > 0f && boss.depth in from - 0.5f..to &&
                abs(boss.u - u[i]) <= halfU[i] + Boss.HALF_WIDTH / Bridge.halfWidth(boss.depth)
            ) {
                boss.hit(volley[i], damage[i])
                events.add(EventKind.BOSS_HIT, u[i], boss.depth, damage[i])
                damage[i] = 0f
            }
            if (damage[i] <= 0f || to > Bridge.FAR_DEPTH + 1f) {
                remove(i)
                continue
            }
            if (abs(u[i]) < Bridge.LANE_EDGE) passGate(i, from, to, events)
        }
        horde.removeDead()
    }

    private fun passGate(i: Int, from: Float, to: Float, events: Events) {
        for (g in gates.indices) {
            val gate = gates[g]
            if (!gate.lit || gate.depth <= from || gate.depth > to) continue
            val pieces = (MAX_PER_VOLLEY / volleySize[i]).coerceIn(1, gate.multiplier)
            val spread = if (g == 0) 0.45f else 0.6f
            val each = damage[i] * gate.multiplier / pieces
            val together = volleySize[i] * pieces
            // Slide the fan sideways if needed so that all of it stays on the bridge.
            val centre = u[i].coerceIn(-0.98f + spread, 0.98f - spread)
            val width = max(halfU[i], max(spread / pieces, 1.1f / together))
            events.add(EventKind.GATE_HIT, u[i], gate.depth, g.toFloat())
            for (p in 1 until pieces) {
                add(u[i], to, each, width, together, volley[i], fanU(centre, spread, p, pieces), boosts[i] + 1)
            }
            targetU[i] = if (pieces == 1) targetU[i] else fanU(centre, spread, 0, pieces)
            damage[i] = each
            halfU[i] = width
            volleySize[i] = together
            boosts[i]++
            kills[i] = KILLS_AFTER_GATE
        }
    }

    private fun fanU(centre: Float, spread: Float, piece: Int, pieces: Int) =
        centre + spread * (2f * (piece + 0.5f) / pieces - 1f)

    private fun remove(i: Int) {
        val last = --size
        u[i] = u[last]
        targetU[i] = targetU[last]
        depth[i] = depth[last]
        damage[i] = damage[last]
        halfU[i] = halfU[last]
        volleySize[i] = volleySize[last]
        volley[i] = volley[last]
        boosts[i] = boosts[last]
        kills[i] = kills[last]
    }

    companion object {
        const val CAPACITY = 512
        const val SPEED = 45f
        const val MAX_PER_VOLLEY = 40

        /**
         * Zombies one bullet can kill. This caps kills per volley, so holding the horde back always
         * takes steady shooting, however large the multipliers get.
         */
        const val MAX_KILLS = 3
        const val KILLS_AFTER_GATE = 1
    }
}
