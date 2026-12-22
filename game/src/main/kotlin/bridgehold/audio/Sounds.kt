package bridgehold.audio

import bridgehold.rules.EventKind
import bridgehold.rules.Events
import kotlin.math.min

/** Chooses which sounds to play. A battle reports hundreds of events, and only a few should be heard. */
class Sounds(private val play: (name: String, volume: Float, pitch: Float) -> Unit) {
    var enabled = true

    private class Rule(val name: String, val volume: Float, val gap: Float, val important: Boolean = false)

    private val lastPlayed = HashMap<String, Float>()

    /** When the latest small sounds were played, oldest at [oldest]. */
    private val recent = FloatArray(MOST_PER_SECOND) { -10f }
    private var oldest = 0
    private var cardsInARow = 0
    private var lastCard = -10f

    /** [now] is the time since the app started, in seconds. */
    fun onEvents(events: Events, now: Float) {
        if (!enabled) return
        var left = MOST_AT_ONCE
        for (important in listOf(true, false)) {
            for (i in 0 until events.size) {
                if (left == 0) return
                val rule = RULES.getValue(events.kind[i])
                if (rule.important == important && allowed(rule, now)) {
                    left--
                    when {
                        events.kind[i] != EventKind.CARD_TAKEN -> play(rule.name, rule.volume, wobble(now))
                        events.value[i] < 0f -> play(MINUS, 0.6f, 1f)
                        events.value[i] > 9f -> play(BONUS, 0.7f, 1f)
                        else -> play(rule.name, rule.volume, risingPitch(now))
                    }
                }
            }
        }
    }

    fun click() {
        if (enabled) play(CLICK, 0.6f, 1f)
    }

    private fun allowed(rule: Rule, now: Float): Boolean {
        if (now - (lastPlayed[rule.name] ?: -10f) < rule.gap) return false
        if (!rule.important) {
            if (now - recent[oldest] < 1f) return false
            recent[oldest] = now
            oldest = (oldest + 1) % recent.size
        }
        lastPlayed[rule.name] = now
        return true
    }

    /** Collecting cards quickly climbs a scale. */
    private fun risingPitch(now: Float): Float {
        cardsInARow = if (now - lastCard < 0.5f) min(cardsInARow + 1, 12) else 0
        lastCard = now
        return 1f + cardsInARow * 0.05f
    }

    private fun wobble(now: Float) = 0.94f + (now * 7.3f % 1f) * 0.12f

    companion object {
        const val MOST_AT_ONCE = 3
        private const val MOST_PER_SECOND = 19
        private const val CLICK = "click"
        private const val MINUS = "minus"
        private const val BONUS = "bonus"

        private val RULES = mapOf(
            EventKind.VOLLEY to Rule("shot", 0.35f, 0.2f),
            EventKind.MECH_VOLLEY to Rule("mech", 0.4f, 0.2f),
            EventKind.GATE_HIT to Rule("gate", 0.3f, 0.18f),
            EventKind.GATE_LIT to Rule("gate_on", 0.5f, 0.3f),
            EventKind.GATE_DARK to Rule("gate_off", 0.5f, 0.3f),
            EventKind.ZOMBIE_DIED to Rule("splat", 0.45f, 0.1f),
            EventKind.SOLDIER_LOST to Rule("hurt", 0.55f, 0.12f),
            EventKind.CARD_TAKEN to Rule("card", 0.5f, 0.05f),
            EventKind.ICE_HIT to Rule("ice", 0.4f, 0.12f),
            EventKind.ICE_BROKEN to Rule("ice_break", 0.9f, 0f, important = true),
            EventKind.BOSS_HIT to Rule("boss_hit", 0.4f, 0.16f),
            EventKind.BOSS_SWING to Rule("boss_swing", 0.9f, 0f, important = true),
            EventKind.BOSS_DIED to Rule("boss_die", 1f, 0f, important = true),
            EventKind.WON to Rule("win", 0.9f, 0f, important = true),
            EventKind.LOST to Rule("lose", 0.9f, 0f, important = true),
        )

        fun nameOf(kind: EventKind) = RULES.getValue(kind).name

        fun names() = RULES.values.map { it.name } + CLICK + MINUS + BONUS
    }
}
