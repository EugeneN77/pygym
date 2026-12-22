package bridgehold.render

import bridgehold.rules.Battle
import bridgehold.rules.Boss
import bridgehold.rules.Bridge
import bridgehold.rules.EventKind
import bridgehold.rules.Events
import bridgehold.rules.Squad
import com.badlogic.gdx.graphics.Color
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/** Sparks, chips and smoke. Removing one moves the last into its place. */
class Bits(private val most: Int) {
    val x = FloatArray(most)
    val y = FloatArray(most)
    val z = FloatArray(most)
    val speedX = FloatArray(most)
    val speedY = FloatArray(most)
    val speedZ = FloatArray(most)
    val width = FloatArray(most)
    val colour = Array(most) { Color.WHITE }

    /** Falls from 1 to 0. */
    val life = FloatArray(most)
    val fade = FloatArray(most)
    val weight = FloatArray(most)

    /** 0 glows, 1 covers what is behind it. */
    val cover = FloatArray(most)
    val grow = FloatArray(most)
    var size = 0
        private set

    fun clear() {
        size = 0
    }

    fun add(
        x: Float, y: Float, z: Float, speedX: Float, speedY: Float, speedZ: Float,
        width: Float, colour: Color, seconds: Float, weight: Float = 0f, cover: Float = 0f, grow: Float = 0f,
    ) {
        if (size == most) return
        val i = size++
        this.x[i] = x
        this.y[i] = y
        this.z[i] = z
        this.speedX[i] = speedX
        this.speedY[i] = speedY
        this.speedZ[i] = speedZ
        this.width[i] = width
        this.colour[i] = colour
        this.life[i] = 1f
        this.fade[i] = 1f / seconds
        this.weight[i] = weight
        this.cover[i] = cover
        this.grow[i] = grow
    }

    fun update(seconds: Float) {
        var i = 0
        while (i < size) {
            life[i] -= fade[i] * seconds
            if (life[i] <= 0f) {
                val last = --size
                x[i] = x[last]; y[i] = y[last]; z[i] = z[last]
                speedX[i] = speedX[last]; speedY[i] = speedY[last]; speedZ[i] = speedZ[last]
                width[i] = width[last]; colour[i] = colour[last]; life[i] = life[last]; fade[i] = fade[last]
                weight[i] = weight[last]; cover[i] = cover[last]; grow[i] = grow[last]
                continue
            }
            x[i] += speedX[i] * seconds
            y[i] += speedY[i] * seconds
            z[i] += speedZ[i] * seconds
            speedY[i] -= weight[i] * seconds
            width[i] += grow[i] * seconds
            if (y[i] < 0.05f && weight[i] > 0f) {
                y[i] = 0.05f
                speedY[i] *= -0.35f
            }
            i++
        }
    }
}

/** Zombies that were just hit: they turn white, fly up and vanish. */
class Ghosts(private val most: Int) {
    val x = FloatArray(most)
    val z = FloatArray(most)
    val turn = FloatArray(most)

    /** Seconds since the hit. */
    val age = FloatArray(most)
    var size = 0
        private set

    fun clear() {
        size = 0
    }

    fun add(x: Float, z: Float, turn: Float) {
        if (size == most) return
        this.x[size] = x
        this.z[size] = z
        this.turn[size] = turn
        age[size++] = 0f
    }

    fun update(seconds: Float) {
        var i = 0
        while (i < size) {
            age[i] += seconds
            if (age[i] >= SECONDS) {
                val last = --size
                x[i] = x[last]; z[i] = z[last]; turn[i] = turn[last]; age[i] = age[last]
            } else {
                z[i] -= 3.2f * seconds
                i++
            }
        }
    }

    companion object {
        const val SECONDS = 0.34f
    }
}

/** A number that floats up from the squad. */
class Pop(var value: Int, val x: Float, val z: Float) {
    var age = 0f
    var text = label()
        private set

    fun grow(by: Int) {
        value += by
        text = label()
        age = 0f
    }

    private fun label() = if (value >= 0) "+$value" else value.toString()
}

/** Everything that flies, flashes and shakes. Follows what the battle reports, never changes it. */
class Effects {
    val bits = Bits(MOST_BITS)
    val ghosts = Ghosts(MOST_GHOSTS)
    val pops = ArrayList<Pop>()

    /** How brightly each gate flashes, 0 to 1. */
    val gateFlash = FloatArray(Bridge.GATE_DEPTHS.size)

    /** How far the camera is thrown around, in world units. */
    var shake = 0f
        private set
    var sinceVolley = 9f
        private set
    var sinceMechVolley = 9f
        private set

    /** How red the edges of the screen are after losing soldiers, 0 to 1. */
    var hurt = 0f
        private set
    private val random = Random(5)

    fun clear() {
        bits.clear()
        ghosts.clear()
        pops.clear()
        gateFlash.fill(0f)
        shake = 0f
        hurt = 0f
    }

    fun update(seconds: Float) {
        bits.update(seconds)
        ghosts.update(seconds)
        for (pop in pops) pop.age += seconds
        pops.removeAll { it.age > POP_SECONDS }
        for (i in gateFlash.indices) gateFlash[i] = max(0f, gateFlash[i] - 5f * seconds)
        shake = if (shake < 0.004f) 0f else shake * max(0f, 1f - 7f * seconds)
        hurt = max(0f, hurt - 1.6f * seconds)
        sinceVolley += seconds
        sinceMechVolley += seconds
    }

    fun onEvents(events: Events) {
        // A mass kill reports hundreds of events in one step. A share of them is enough to look full.
        var small = MOST_SMALL_PER_STEP
        for (i in 0 until events.size) {
            val u = events.u[i]
            val depth = events.depth[i]
            val value = events.value[i]
            when (events.kind[i]) {
                EventKind.VOLLEY -> volley(u, value.toInt())
                EventKind.MECH_VOLLEY -> {
                    sinceMechVolley = 0f
                    for (side in -1..1 step 2) flash(Bridge.worldX(u, 0f) + side * 0.7f, 1.15f, -2.6f, 0.9f, FIRE, 0.09f)
                }
                EventKind.GATE_HIT -> {
                    gateFlash[value.toInt().coerceIn(gateFlash.indices)] = 1f
                    if (small-- > 0) spray(u, depth, 0.9f, 3, GATE_SPARK, 4f, 0.17f, 0.35f)
                }
                EventKind.GATE_LIT -> for (n in -6..6) spray(n / 6.5f, depth, 0.8f, 2, GATE_SPARK, 3f, 0.24f, 0.55f)
                EventKind.GATE_DARK -> for (n in -6..6) smoke(Bridge.worldX(n / 6.5f, depth), 0.6f, curvedZ(n / 6.5f, depth), GREY, 0.9f, 0.5f)
                EventKind.ZOMBIE_DIED -> {
                    ghosts.add(Bridge.worldX(u, depth), curvedZ(u, depth), random.nextFloat() - 0.5f)
                    if (small-- > 0) spray(u, depth, 0.7f, 2, HIT_SPARK, 4.5f, 0.2f, 0.4f)
                }
                EventKind.SOLDIER_LOST -> {
                    hurt = min(1f, hurt + 0.22f)
                    if (small-- > 0) {
                        spray(u, depth, 0.8f, 4, HURT_SPARK, 4f, 0.24f, 0.45f)
                        smoke(Bridge.worldX(u, depth), 0.5f, -depth, GREY, 0.8f, 0.45f)
                    }
                }
                EventKind.CARD_TAKEN -> card(u, value.toInt())
                EventKind.ICE_HIT -> if (small-- > 0) chips(u, depth, 2, 0.16f, 3.5f)
                EventKind.ICE_BROKEN -> {
                    shake = max(shake, 0.28f)
                    chips(u, depth, 60, 0.34f, 7f)
                    for (n in 0..9) smoke(Bridge.worldX(u, depth) + spread(1.4f), 0.4f + 2f * random.nextFloat(), curvedZ(1f, depth) + spread(1f), FROST, 1.4f, 0.8f)
                }
                EventKind.BOSS_HIT -> if (small-- > 0) spray(u, depth - 0.8f, 1.8f, 2, FIRE, 4f, 0.22f, 0.3f)
                EventKind.BOSS_SWING -> {
                    shake = max(shake, 0.34f)
                    hurt = 1f
                    for (n in 0..15) smoke(Bridge.worldX(u, 0f) + spread(1.8f), 0.2f, -Boss.REACH / 2 + spread(1f), GREY, 1.3f, 0.6f)
                    spray(u, 0.8f, 0.4f, 24, FIRE, 7f, 0.26f, 0.5f)
                }
                EventKind.BOSS_DIED -> {
                    shake = max(shake, 0.42f)
                    for (n in 0..7) spray(u, depth, 0.6f + n * 0.4f, 12, if (n % 2 == 0) FIRE else HIT_SPARK, 8f, 0.38f, 0.9f)
                    for (n in 0..17) smoke(Bridge.worldX(u, depth) + spread(1.6f), 3f * random.nextFloat(), curvedZ(u, depth) + spread(1f), GREY, 2f, 1.1f)
                }
                EventKind.WON -> for (n in 0..90) confetti()
                EventKind.LOST -> Unit
            }
        }
    }

    private fun volley(u: Float, columns: Int) {
        sinceVolley = 0f
        val shown = columns.coerceIn(1, Squad.MAX_COLUMNS)
        for (c in 0 until shown) {
            val x = Bridge.worldX(u, 0f) + (c - (shown - 1) / 2f) * SquadView.GAP
            flash(x + 0.08f, 0.66f, -1.15f, 0.55f, FIRE, 0.08f)
        }
    }

    private fun card(u: Float, value: Int) {
        val x = Bridge.worldX(u, 0f)
        val latest = pops.lastOrNull()
        if (latest != null && latest.age < 0.25f && (latest.value > 0) == (value > 0) && value in -9..9) latest.grow(value)
        else pops += Pop(value, x, 0f)
        val colour = if (value > 0) (if (value > 9) GOLD else GATE_SPARK) else HURT_SPARK
        spray(u, 0.2f, 0.6f, if (value in -9..9) 5 else 26, colour, 5f, 0.22f, 0.5f)
    }

    // ------------------------------------------------------------ building blocks

    private fun spread(by: Float) = (random.nextFloat() - 0.5f) * 2f * by

    private fun spray(u: Float, depth: Float, height: Float, count: Int, colour: Color, speed: Float, width: Float, seconds: Float) {
        val x = Bridge.worldX(u, depth)
        val z = curvedZ(u, depth)
        repeat(count) {
            val angle = random.nextFloat() * 2f * PI.toFloat()
            val out = speed * (0.35f + 0.65f * random.nextFloat())
            bits.add(
                x + spread(0.12f), height, z, cos(angle) * out * 0.75f, out * random.nextFloat(), sin(angle) * out * 0.75f,
                width * (0.6f + 0.7f * random.nextFloat()), colour, seconds * (0.6f + 0.6f * random.nextFloat()), weight = 9f,
            )
        }
    }

    private fun chips(u: Float, depth: Float, count: Int, width: Float, speed: Float) {
        val x = Bridge.worldX(u, depth)
        val z = curvedZ(1f, depth) + 0.7f
        repeat(count) {
            bits.add(
                x + spread(0.7f), 0.4f + 1.7f * random.nextFloat(), z, spread(speed * 0.7f), speed * (0.3f + 0.8f * random.nextFloat()), speed * 0.7f * random.nextFloat(),
                width * (0.5f + 0.8f * random.nextFloat()), FROST, 0.5f + 0.6f * random.nextFloat(), weight = 14f, cover = 0.9f,
            )
        }
    }

    private fun smoke(x: Float, y: Float, z: Float, colour: Color, width: Float, seconds: Float) =
        bits.add(x, y, z, spread(0.5f), 0.7f + random.nextFloat(), spread(0.4f), width, colour, seconds, cover = 0.55f, grow = 1.4f)

    private fun flash(x: Float, y: Float, z: Float, width: Float, colour: Color, seconds: Float) =
        bits.add(x, y, z, 0f, 0f, 0f, width, colour, seconds)

    private fun confetti() {
        bits.add(
            spread(4.5f), 5f + 7f * random.nextFloat(), -8f + spread(9f), spread(1f), -0.6f - random.nextFloat(), spread(0.6f),
            0.26f + 0.2f * random.nextFloat(), CONFETTI[random.nextInt(CONFETTI.size)], 1.8f + 2f * random.nextFloat(), weight = 1.6f, cover = 1f,
        )
    }

    companion object {
        const val MOST_BITS = 1000
        const val MOST_GHOSTS = 320
        const val POP_SECONDS = 0.8f
        private const val MOST_SMALL_PER_STEP = 45
        private val FIRE = rgb(0xFFB02E)
        private val HIT_SPARK = rgb(0xFF7A3C)
        private val HURT_SPARK = rgb(0xFF3B3B)
        private val GATE_SPARK = rgb(0x5CC8FF)
        private val GOLD = rgb(0xFFD23F)
        private val FROST = rgb(0xE2F6FF)
        private val GREY = rgb(0xB9B4BC)
        private val CONFETTI = listOf(0xFFD23F, 0x5CC8FF, 0xFF6B8B, 0x8BE36B, 0xFFFFFF).map { rgb(it) }
    }
}
