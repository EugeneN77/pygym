package bridgehold.rules

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

enum class ZombieKind(val speed: Float, val health: Float) {
    WALKER(1f, 1f),
    RUNNER(2.2f, 0.5f),
    ARMOURED(1f, 4f),
}

/** Every zombie on the bridge, plus the rows still waiting beyond the far end. */
class Horde(private val spec: LevelSpec, private val random: Random) {
    val u = FloatArray(CAPACITY)
    val depth = FloatArray(CAPACITY)
    val health = FloatArray(CAPACITY)
    val kind = Array(CAPACITY) { ZombieKind.WALKER }

    /** 1 when just hit, fading to 0. */
    val hurt = FloatArray(CAPACITY)

    /** Stays with a zombie for life, so each one can look and walk differently. */
    val id = IntArray(CAPACITY)

    /** Which wave each zombie came with, counting from 0. */
    val wave = IntArray(CAPACITY)
    var size = 0
        private set

    /** Zombies that have not stepped onto the bridge yet. */
    var waiting = 0
        private set
    val total: Int

    private val homeU = FloatArray(CAPACITY)
    private class Row(val offset: Float, val kind: ZombieKind, val count: Int, val wave: Int)

    private val rows = ArrayDeque<Row>()
    private var travelled = 0f
    private var nextId = 0

    /** Just behind where the last row starts. */
    val tailDepth: Float

    // Zombies sorted into one-unit slices of depth, so bullets only look at nearby ones.
    private val sliceStart = IntArray(SLICES + 1)
    private val cursor = IntArray(SLICES + 1)
    private val order = IntArray(CAPACITY)

    init {
        var offset = spec.startDepth
        spec.waveHealth.forEachIndexed { wave, health ->
            repeat(spec.rowsPerWave) { row ->
                val runners = wave + row > 1 && random.nextFloat() < spec.runnerShare
                rows += if (runners) Row(offset, ZombieKind.RUNNER, max(1, spec.columns / 2), wave)
                else Row(offset, ZombieKind.WALKER, spec.columns, wave)
                offset += ROW_GAP
            }
            offset += spec.waveGap * ROW_GAP
        }
        tailDepth = offset - spec.waveGap * ROW_GAP + 3f
        total = rows.sumOf { it.count }
        waiting = total
        while (rows.isNotEmpty() && enterRow()) Unit
    }

    /** Depth of the zombie closest to the squad. */
    val front: Float
        get() {
            var nearest = Float.MAX_VALUE
            for (i in 0 until size) nearest = min(nearest, depth[i])
            return nearest
        }

    internal fun add(u: Float, depth: Float, kind: ZombieKind, health: Float, wave: Int = 0) {
        if (size == CAPACITY) return
        this.u[size] = u
        homeU[size] = u
        this.depth[size] = depth
        this.kind[size] = kind
        this.health[size] = health
        hurt[size] = 0f
        this.wave[size] = wave
        id[size] = nextId++
        size++
    }

    /** Brings the next row onto the bridge if it has arrived and there is space. */
    private fun enterRow(): Boolean {
        val row = rows.first()
        val at = row.offset - travelled
        if (at > Bridge.FAR_DEPTH || size + row.count > CAPACITY) return false
        rows.removeFirst()
        waiting -= row.count
        val space = 1.84f / row.count
        val stagger = if (row.count > 1 && rows.size % 2 == 0) space / 4 else -space / 4
        for (i in 0 until row.count) {
            val spread = if (row.count == 1) 0f
            else -0.92f + (i + 0.5f) * space + stagger + (random.nextFloat() - 0.5f) * space * 0.4f
            val armoured = row.kind == ZombieKind.WALKER && random.nextFloat() < spec.armourShare
            val kind = if (armoured) ZombieKind.ARMOURED else row.kind
            val wobble = if (row.count == 1) 0f else (random.nextFloat() - 0.5f) * 0.5f
            add(spread, at + wobble, kind, spec.waveHealth[row.wave] * kind.health, row.wave)
        }
        return true
    }

    /** Walks everyone forward. Zombies that touch the squad take one soldier each. */
    internal fun walk(squad: Squad, events: Events) {
        val pace = spec.hordeSpeed * Battle.STEP
        // Rows that are kept out by a full bridge wait at the far end.
        if (rows.isEmpty() || rows.first().offset - travelled > Bridge.FAR_DEPTH) travelled += pace
        while (rows.isNotEmpty() && enterRow()) Unit

        for (i in size - 1 downTo 0) {
            val stride = pace * kind[i].speed
            if (depth[i] < CLOSING_DEPTH) {
                val target = squad.u + homeU[i] * squad.halfU
                val left = depth[i] - TOUCH_DEPTH
                u[i] += if (left <= stride) target - u[i] else (target - u[i]) * stride / left
            }
            depth[i] -= stride
            hurt[i] = max(0f, hurt[i] - Battle.STEP * 6f)
            if (depth[i] <= TOUCH_DEPTH && squad.count > 0) {
                squad.count--
                events.add(EventKind.SOLDIER_LOST, u[i], depth[i])
                remove(i)
            }
        }
    }

    internal fun sortBySlice() {
        sliceStart.fill(0)
        for (i in 0 until size) sliceStart[sliceOf(depth[i]) + 1]++
        for (s in 0 until SLICES) sliceStart[s + 1] += sliceStart[s]
        sliceStart.copyInto(cursor)
        for (i in 0 until size) order[cursor[sliceOf(depth[i])]++] = i
    }

    /**
     * Hits zombies between two depths, spending [damage] and at most [kills] kills.
     * Returns the damage left over, or 0 when the shot is spent. Call [sortBySlice] first,
     * and [removeDead] once every shot of the step has landed.
     */
    internal fun strike(shotU: Float, halfU: Float, from: Float, to: Float, damage: Float, kills: IntArray, shot: Int, events: Events): Float {
        var left = damage
        for (slice in sliceOf(from - REACH)..sliceOf(to)) {
            for (at in sliceStart[slice] until sliceStart[slice + 1]) {
                val i = order[at]
                if (health[i] <= 0f || depth[i] > to || depth[i] < from - REACH) continue
                if (abs(u[i] - shotU) > halfU + HALF_WIDTH / Bridge.halfWidth(depth[i])) continue
                val taken = min(left, health[i])
                health[i] -= taken
                left -= taken
                if (health[i] <= 0f) {
                    events.add(EventKind.ZOMBIE_DIED, u[i], depth[i], kind[i].ordinal.toFloat())
                    if (--kills[shot] <= 0) return 0f
                } else {
                    hurt[i] = 1f
                }
                if (left <= 0f) return 0f
            }
        }
        return left
    }

    internal fun removeDead() {
        for (i in size - 1 downTo 0) if (health[i] <= 0f) remove(i)
    }

    private fun remove(i: Int) {
        val last = --size
        u[i] = u[last]
        homeU[i] = homeU[last]
        depth[i] = depth[last]
        health[i] = health[last]
        kind[i] = kind[last]
        hurt[i] = hurt[last]
        id[i] = id[last]
        wave[i] = wave[last]
    }

    private fun sliceOf(depth: Float) = depth.toInt().coerceIn(0, SLICES - 1)

    companion object {
        const val CAPACITY = 1400
        const val ROW_GAP = 0.95f
        const val TOUCH_DEPTH = 0.35f

        /** From here on zombies turn towards the squad. */
        const val CLOSING_DEPTH = 5f
        const val HALF_WIDTH = 0.3f

        /** How far behind a bullet a zombie can be and still be hit, so none walk through a shot. */
        private const val REACH = 0.5f
        private const val SLICES = 64
    }
}
