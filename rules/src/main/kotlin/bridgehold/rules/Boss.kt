package bridgehold.rules

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/** Walks in behind the last wave and swings at the squad until one side is gone. */
class Boss(val fullHealth: Int, private val speed: Float, depth: Float) {
    var u = 0f
        private set
    var depth = depth
        internal set
    private var health = fullHealth.toFloat()
    val shownHealth: Int get() = ceil(health).toInt()
    val alive: Boolean get() = health > 0f

    /** 1 when just hit, fading to 0. */
    var hurt = 0f
        private set

    /** Seconds until the next swing lands, once close enough. */
    var untilSwing = SWING_SECONDS / 2
        private set
    val swinging: Boolean get() = depth <= REACH

    // Damage already taken from recent volleys, so that a single volley can't take too much.
    private val volleyIds = IntArray(8) { -1 }
    private val volleyDamage = FloatArray(8)

    internal fun hit(volley: Int, damage: Float) {
        val slot = volley % volleyIds.size
        if (volleyIds[slot] != volley) {
            volleyIds[slot] = volley
            volleyDamage[slot] = 0f
        }
        val taken = min(damage, fullHealth * MOST_PER_VOLLEY - volleyDamage[slot])
        if (taken <= 0f) return
        volleyDamage[slot] += taken
        health = max(0f, health - taken)
        hurt = 1f
    }

    internal fun act(squad: Squad, events: Events) {
        hurt = max(0f, hurt - Battle.STEP * 6f)
        if (depth > REACH) {
            depth = max(REACH, depth - speed * Battle.STEP)
            if (depth < 12f) u += (squad.u - u) * 0.02f
            return
        }
        u += (squad.u - u) * 0.02f
        untilSwing -= Battle.STEP
        if (untilSwing <= 0f) {
            untilSwing += SWING_SECONDS
            squad.count = max(0, squad.count - max(1, (squad.count + 3) / 4))
            events.add(EventKind.BOSS_SWING, squad.u, 0f)
        }
    }

    companion object {
        const val HALF_WIDTH = 1.3f
        const val REACH = 1.6f
        const val SWING_SECONDS = 1.2f

        /** Share of the boss's health one volley can take, so that every boss fight lasts a while. */
        private const val MOST_PER_VOLLEY = 1f / 60f
    }
}
