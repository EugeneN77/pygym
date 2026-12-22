import bridgehold.rules.Battle
import bridgehold.rules.EventKind
import bridgehold.rules.LevelSpec
import bridgehold.rules.Levels
import bridgehold.rules.ParkedPlayer
import bridgehold.rules.Result
import bridgehold.rules.SensiblePlayer
import bridgehold.rules.play
import bridgehold.rules.spareToughness
import bridgehold.rules.tougher
import java.io.File
import java.util.stream.IntStream
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Sets how tough each level's enemies are, using a scripted player.
 *
 * `./gradlew :tools:tuner:run` prints how every level plays.
 * `./gradlew :tools:tuner:run --args=write` first rewrites waveHealth, bossHealth, twoStars and
 * threeStars in levels.csv. Every other column is yours to edit by hand.
 */
fun main(args: Array<String>) {
    val file = File("rules/src/main/resources/levels.csv")
    var levels = Levels.parse(file.readText())
    if ("write" in args) {
        levels = inParallel(levels, ::tune)
        file.writeText(rewrite(file.readText(), levels))
    }
    val traced = args.mapNotNull { it.toIntOrNull() }
    if (traced.isEmpty()) inParallel(levels, ::describe).forEach(::println)
    else traced.forEach { println(timeline(levels[it - 1])) }
}

/** How one level unfolds, a line every four seconds. */
private fun timeline(spec: LevelSpec): String = buildString {
    appendLine("level ${spec.number}")
    val battle = Battle(spec)
    val player = SensiblePlayer()
    var step = 0
    while (battle.result == Result.PLAYING && battle.seconds < 240f) {
        battle.targetU = player.targetU(battle)
        battle.step()
        if (step++ % 240 == 0) {
            appendLine(
                "%4.0fs squad %4d at %5.2f front %5.1f zombies %4d ice %5s mech %4.1f gates %s boss %s".format(
                    battle.seconds, battle.squad.count, battle.squad.u, battle.horde.front.coerceAtMost(99f), battle.horde.size,
                    battle.lanes.ice?.shownHealth ?: "-", battle.lanes.mechSeconds,
                    battle.gates.joinToString("") { if (it.lit) "#" else "." },
                    battle.boss?.let { "%d at %.0f".format(it.shownHealth, it.depth) } ?: "-",
                ),
            )
        }
    }
    append("${battle.result} at ${battle.seconds.toInt()}s with ${battle.squad.count}")
}

private fun <T : Any> inParallel(levels: List<LevelSpec>, work: (LevelSpec) -> T): List<T> =
    IntStream.range(0, levels.size).parallel().mapToObj { work(levels[it]) }.toList()

/** How close to the limit a level is: gentle at first, demanding at the end. */
private fun challenge(level: Int) = 0.45f + 0.4f * (level - 1) / 29f

private fun wins(spec: LevelSpec) = play(spec, SensiblePlayer()).result == Result.WON

/** The highest value, stepping up from [from], that [ok] still accepts. */
private fun highest(from: Float, step: Float, ok: (Float) -> Boolean): Float {
    var value = from
    while (value < 1e6f && ok(value * step)) value *= step
    return value
}

// Above these the outcome hangs on a single gate: either everything dies or nothing does.
private const val MOST_EARLY = 12f
private fun mostBoss(level: Int) = 2000f * level

/** Weaker than this and a single soldier behind two gates can hold the bridge alone. */
private const val LEAST_EARLY = 4f
private fun mostLate(level: Int) = 200f + 12f * level

/** From this level on, staying in one place must not be enough. */
private const val FIRST_ACTIVE_LEVEL = 6

private fun parkedWins(spec: LevelSpec) =
    (-15..15).map { it / 10f }.filter { play(spec, ParkedPlayer(it)).result == Result.WON }

/** Wins without the squad being used as a shield. */
private fun holds(spec: LevelSpec, iceBroken: Int): Boolean {
    val battle = Battle(spec)
    val player = SensiblePlayer()
    var most = 0
    var lost = 0
    var broken = 0
    while (battle.result == Result.PLAYING && battle.seconds < 180f) {
        battle.targetU = player.targetU(battle)
        battle.step()
        most = maxOf(most, battle.squad.count)
        for (e in 0 until battle.events.size) when (battle.events.kind[e]) {
            EventKind.SOLDIER_LOST -> lost++
            EventKind.ICE_BROKEN -> broken++
            else -> Unit
        }
    }
    return battle.result == Result.WON && lost <= 3 + most / 10 && broken >= iceBroken
}

/** Within a group of waves each one is a little tougher than the one before. */
private fun ramp(base: Float, waves: Int) = List(waves) { tidy(base * (1f + 0.25f * it)) }

/**
 * Early waves are set so that a sensible player can hold them and still find time to break the
 * ice. Late waves are then set to match a squad that has the bonus cards.
 */
private fun tune(spec: LevelSpec): LevelSpec {
    val share = challenge(spec.number)
    val waves = spec.waveHealth.size
    val early = if (spec.iceHealth.isEmpty()) waves else (waves + 1) / 2
    val ice = spec.iceHealth.size.coerceAtMost(1)
    val base = spec.copy(bossHealth = 0)

    val firstLimit = highest(0.5f, 1.08f) { holds(base.copy(waveHealth = ramp(it, early)), ice) }
    var health = ramp((firstLimit * share).coerceIn(LEAST_EARLY, MOST_EARLY), early)
    if (early < waves) {
        val lateLimit = highest(health.last(), 1.08f) { holds(base.copy(waveHealth = health + ramp(it, waves - early)), ice) }
        health = health + ramp((lateLimit * share).coerceIn(health.last(), mostLate(spec.number)), waves - early)
    }
    var tuned = base.copy(waveHealth = health)
    if (spec.number >= FIRST_ACTIVE_LEVEL) while (parkedWins(tuned).isNotEmpty()) {
        tuned = tuned.copy(waveHealth = tuned.waveHealth.map { tidy(it * 1.1f) })
    }
    if (spec.bossHealth > 0) {
        val most = highest(1000f, 1.15f) { holds(tuned.copy(bossHealth = it.toInt()), ice) }
        tuned = tuned.copy(bossHealth = tidy(minOf(most * share, mostBoss(spec.number))).toInt())
    }
    // The scripted player isn't perfectly consistent, so make sure there is always some slack.
    while (listOf(1f, 1.06f, 1.12f).any { !holds(tuned.tougher(it), ice) }) {
        tuned = tuned.copy(waveHealth = tuned.waveHealth.map { tidy(it * 0.93f) }, bossHealth = tidy(tuned.bossHealth * 0.93f + 0.01f).toInt())
        if (tuned.waveHealth.last() < 1f) error("level ${spec.number} can't be tuned")
    }
    val left = play(tuned, SensiblePlayer()).squad.count
    return tuned.copy(twoStars = (left * 0.5f).toInt().coerceAtLeast(2), threeStars = (left * 0.85f).toInt().coerceAtLeast(3))
}

/** Rounds to two significant digits, so the file stays readable. */
private fun tidy(value: Float): Float {
    val scale = 10.0.pow(log10(value).toInt() - if (value < 1f) 2 else 1)
    return ((value / scale).roundToInt() * scale).toFloat()
}

private fun rewrite(csv: String, levels: List<LevelSpec>): String {
    val lines = csv.trimEnd().lines()
    val columns = lines.first().split(',').map { it.trim() }
    val rows = lines.drop(1).zip(levels) { line, level ->
        val cells = line.split(",", limit = columns.size).toMutableList()
        cells[columns.indexOf("waveHealth")] = level.waveHealth.joinToString(";")
        cells[columns.indexOf("bossHealth")] = level.bossHealth.toString()
        cells[columns.indexOf("twoStars")] = level.twoStars.toString()
        cells[columns.indexOf("threeStars")] = level.threeStars.toString()
        cells.joinToString(",")
    }
    return (listOf(lines.first()) + rows).joinToString("\n", postfix = "\n")
}

private fun describe(spec: LevelSpec): String {
    val end = play(spec, SensiblePlayer())
    val slow = play(spec, SensiblePlayer(reactionSeconds = 0.8f))
    return "%2d %-7s %4.0fs left %5d stars %d | slow %-4s %5d | spare %5.2f | zombies %4d boss %7d | parked %s | %s".format(
        spec.number, end.result, end.seconds, end.squad.count, end.stars, slow.result, slow.squad.count,
        spareToughness(spec), end.horde.total, spec.bossHealth, parkedWins(spec), spec.waveHealth,
    )
}
