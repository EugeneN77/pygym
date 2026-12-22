package bridgehold.rules

/** Everything that makes one level different from another. One row of `levels.csv`. */
data class LevelSpec(
    val number: Int,
    val startSquad: Int,
    /** Cards per second streaming down the left lane. */
    val cardRate: Float,
    /** Every how many cards one is a minus card. 0 means never. */
    val minusEvery: Int,
    val minusValue: Int,
    /** Multipliers, nearest gate first. */
    val gates: List<Int>,
    /** Health of each ice block, in the order they arrive. */
    val iceHealth: List<Int>,
    /** How many +99 cards each broken ice block releases. */
    val bonusCards: Int,
    val waves: Int,
    val rowsPerWave: Int,
    /** Zombies side by side in one row. */
    val columns: Int,
    /** Empty rows between two waves. */
    val waveGap: Int,
    /** Health of a walker in the first wave. */
    val zombieHealth: Float,
    /** Each wave has this many times the health of the one before it. */
    val healthGrowth: Float,
    /** Depth units per second. */
    val hordeSpeed: Float,
    /** Where the first row starts. */
    val startDepth: Float,
    /** Share of rows that are fast runners, 0 to 1. */
    val runnerShare: Float,
    /** Share of zombies that wear armour, 0 to 1. */
    val armourShare: Float,
    /** 0 means no boss. */
    val bossHealth: Int,
    /** Soldiers left needed for two and three stars. */
    val twoStars: Int,
    val threeStars: Int,
    /** Shown once when the level starts. Empty for none. */
    val hint: String,
)
