package bridgehold.rules

enum class EventKind {
    VOLLEY, MECH_VOLLEY, GATE_HIT, GATE_LIT, GATE_DARK, ZOMBIE_DIED, SOLDIER_LOST,
    CARD_TAKEN, ICE_HIT, ICE_BROKEN, BOSS_HIT, BOSS_SWING, BOSS_DIED, WON, LOST,
}

/** What happened during the latest step, for effects and sound. Reused, so nothing is allocated. */
class Events {
    val kind = Array(CAPACITY) { EventKind.VOLLEY }
    val u = FloatArray(CAPACITY)
    val depth = FloatArray(CAPACITY)

    /** Card value, gate index, zombie kind or damage, depending on [kind]. */
    val value = FloatArray(CAPACITY)
    var size = 0
        private set

    internal fun clear() {
        size = 0
    }

    internal fun add(kind: EventKind, u: Float = 0f, depth: Float = 0f, value: Float = 0f) {
        if (size == CAPACITY) return
        this.kind[size] = kind
        this.u[size] = u
        this.depth[size] = depth
        this.value[size] = value
        size++
    }

    companion object {
        const val CAPACITY = 2048
    }
}
