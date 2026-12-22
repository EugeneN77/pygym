package bridgehold.rules

/**
 * A level where nothing happens on its own: one very tough zombie stands still at the far end,
 * so the battle keeps going while a test sets up exactly what it needs.
 */
fun quietLevel(
    squad: Int = 1,
    gates: List<Int> = emptyList(),
    ice: List<Int> = emptyList(),
    bonusCards: Int = 3,
    cardRate: Float = 0f,
    minusEvery: Int = 0,
    boss: Int = 0,
) = LevelSpec(
    number = 1, startSquad = squad, cardRate = cardRate, minusEvery = minusEvery, minusValue = 10,
    gates = gates, iceHealth = ice, bonusCards = bonusCards,
    waves = 1, rowsPerWave = 1, columns = 1, waveGap = 0,
    zombieHealth = 1e9f, healthGrowth = 1f, hordeSpeed = 0f, startDepth = 58f,
    runnerShare = 0f, armourShare = 0f, bossHealth = boss, twoStars = 10, threeStars = 20, hint = "",
)

/** A level whose only wave is already on the doorstep. */
fun oneWave(squad: Int, zombies: Int, health: Float = 1f, startDepth: Float = 3f, speed: Float = 2f, boss: Int = 0) =
    quietLevel(squad = squad, boss = boss).copy(
        columns = zombies, zombieHealth = health, startDepth = startDepth, hordeSpeed = speed,
    )

fun Battle.run(seconds: Float) = repeat((seconds * 60).toInt()) { step() }

/** Steps until [condition] holds, failing the test if that takes too long. */
fun Battle.runUntil(maxSeconds: Float = 60f, condition: Battle.() -> Boolean) {
    repeat((maxSeconds * 60).toInt()) {
        if (condition()) return
        step()
    }
    throw AssertionError("condition not reached in $maxSeconds s; squad ${squad.count}, result $result")
}

/** Moves the squad at once, so a test doesn't have to wait for it to slide. */
fun Battle.standAt(u: Float) {
    targetU = u
    squad.u = u
}

fun Bullets.totalDamage(where: (u: Float) -> Boolean = { true }): Double =
    (0 until size).filter { where(u[it]) }.sumOf { damage[it].toDouble() }

fun Battle.eventsOf(kind: EventKind): Int = (0 until events.size).count { events.kind[it] == kind }
