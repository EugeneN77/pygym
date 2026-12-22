package bridgehold.rules

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max

enum class CardKind { PLUS, MINUS, BONUS }

class Card(val kind: CardKind, val value: Int, depth: Float) {
    var depth = depth
        internal set

    /** Bonus cards wait behind their ice block until it breaks. */
    var moving = kind != CardKind.BONUS
        internal set
    val laneU: Float get() = if (kind == CardKind.BONUS) SideLanes.CENTRE else -SideLanes.CENTRE
}

class Ice(val fullHealth: Int, depth: Float) {
    var depth = depth
        internal set
    private var health = fullHealth.toFloat()
    val shownHealth: Int get() = ceil(health).toInt()
    val broken: Boolean get() = health <= 0f

    internal fun hit(damage: Float) {
        health = max(0f, health - damage)
    }
}

/** The card lane on the left, and the ice block with its bonus cards on the right. */
class SideLanes(private val spec: LevelSpec) {
    private val allCards = ArrayList<Card>()
    val cards: List<Card> get() = allCards
    var ice: Ice? = null
        private set

    /** How much longer the freed mech will fight. */
    var mechSeconds = 0f
        internal set

    private var iceUsed = 0
    private var cardsMade = 0
    private val cardGap = if (spec.cardRate > 0f) CARD_SPEED / spec.cardRate else 0f

    init {
        if (cardGap > 0f) {
            var depth = 5f
            while (depth < Bridge.FAR_DEPTH) {
                addStreamCard(depth)
                depth += cardGap
            }
        }
        placeIce(ICE_DEPTH)
    }

    private fun addStreamCard(depth: Float) {
        cardsMade++
        val minus = spec.minusEvery > 0 && cardsMade % spec.minusEvery == 0
        allCards += if (minus) Card(CardKind.MINUS, -spec.minusValue, depth) else Card(CardKind.PLUS, 1, depth)
    }

    private fun placeIce(depth: Float) {
        val health = spec.iceHealth.getOrNull(iceUsed) ?: return
        iceUsed++
        ice = Ice(health, depth)
        repeat(spec.bonusCards) { allCards += Card(CardKind.BONUS, BONUS_VALUE, depth + 4f + it * BONUS_GAP) }
    }

    internal fun move(squad: Squad, events: Events) {
        ice?.let { block ->
            if (block.broken) {
                events.add(EventKind.ICE_BROKEN, CENTRE, block.depth)
                mechSeconds = MECH_SECONDS
                ice = null
                for (card in allCards) card.moving = true
            } else if (block.depth > ICE_DEPTH) {
                val slide = minOf(ARRIVAL_SPEED * Battle.STEP, block.depth - ICE_DEPTH)
                block.depth -= slide
                for (card in allCards) if (!card.moving) card.depth -= slide
            }
        }

        var furthest = 0f
        val iterator = allCards.iterator()
        while (iterator.hasNext()) {
            val card = iterator.next()
            val before = card.depth
            if (card.moving) card.depth -= (if (card.kind == CardKind.BONUS) BONUS_SPEED else CARD_SPEED) * Battle.STEP
            if (before > PICKUP_DEPTH && card.depth <= PICKUP_DEPTH && touches(squad, card)) {
                squad.count = max(1, squad.count + card.value)
                events.add(EventKind.CARD_TAKEN, squad.u, 0f, card.value.toFloat())
                iterator.remove()
            } else if (card.depth < GONE_DEPTH) {
                iterator.remove()
            } else if (card.kind != CardKind.BONUS) {
                furthest = max(furthest, card.depth)
            }
        }
        if (cardGap > 0f && furthest <= Bridge.FAR_DEPTH - cardGap) addStreamCard(furthest + cardGap)
        if (ice == null && iceUsed in 1 until spec.iceHealth.size && allCards.none { it.kind == CardKind.BONUS }) {
            placeIce(ARRIVAL_DEPTH)
        }
    }

    private fun touches(squad: Squad, card: Card) =
        abs(squad.u - card.laneU) <= squad.halfU * 0.6f + 0.28f

    companion object {
        /** Middle of the right lane. The left lane mirrors it. */
        const val CENTRE = 1.435f
        const val ICE_DEPTH = 15f
        const val MECH_SECONDS = 12f
        const val BONUS_VALUE = 99
        private const val ARRIVAL_DEPTH = 45f
        private const val ARRIVAL_SPEED = 10f
        private const val CARD_SPEED = 4.5f
        private const val BONUS_SPEED = 6f
        private const val BONUS_GAP = 4f
        private const val PICKUP_DEPTH = 0.2f
        private const val GONE_DEPTH = -8f
    }
}
