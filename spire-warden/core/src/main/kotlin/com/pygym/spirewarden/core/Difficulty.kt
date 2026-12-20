package com.pygym.spirewarden.core

/**
 * Wave-1 tuning for each difficulty; Game ramps most values up every wave.
 * Measured with DifficultyTest's skilled autopilot: NORMAL is about 2x and HARD about 4x
 * harder than EASY (the original tuning), by mean survival time.
 */
enum class Difficulty(
    val label: String,
    /** Average seconds between dive launches, its drop per wave, and its floor. */
    val diveInterval: Float,
    val intervalRamp: Float,
    val minInterval: Float,
    /** Gargoyles allowed to dive at once, and the cap as waves go on. */
    val divers: Int,
    val diversCap: Int,
    val diveSpeed: Float,
    val diveSpeedCap: Float,
    /** How hard divers swerve toward the warden, and how far above the rampart they stop. */
    val steer: Float,
    val steerCap: Float,
    val steerCutoff: Float,
    val emberSpeed: Float,
    val emberSpeedCap: Float,
    /** Embers per dive: between minShots and shots (rising with waves). */
    val minShots: Int,
    val shots: Int,
    /** 1 = embers aimed straight at the warden; aimLead > 0 leads a moving warden. */
    val aimAccuracy: Float,
    val aimLead: Float,
    val aimClamp: Float,
    /** Raid leaders fire a three-way spread. */
    val raidSpread: Boolean,
    /** Seconds between embers from perched gargoyles; 0 = they never shoot. */
    val snipeInterval: Float,
    val raidChance: Float,
    val respawnGrace: Float,
) {
    EASY(
        label = "EASY",
        diveInterval = 2.6f, intervalRamp = 0.18f, minInterval = 0.7f,
        divers = 3, diversCap = 7,
        diveSpeed = 150f, diveSpeedCap = 240f,
        steer = 110f, steerCap = 170f, steerCutoff = 110f,
        emberSpeed = 190f, emberSpeedCap = 300f,
        minShots = 1, shots = 2,
        aimAccuracy = 0.55f, aimLead = 0f, aimClamp = 70f,
        raidSpread = false,
        snipeInterval = 0f,
        raidChance = 0.22f,
        respawnGrace = 1.5f,
    ),
    NORMAL(
        label = "NORMAL",
        diveInterval = 1.8f, intervalRamp = 0.14f, minInterval = 0.55f,
        divers = 4, diversCap = 8,
        diveSpeed = 175f, diveSpeedCap = 260f,
        steer = 140f, steerCap = 200f, steerCutoff = 95f,
        emberSpeed = 235f, emberSpeedCap = 320f,
        minShots = 1, shots = 3,
        aimAccuracy = 0.8f, aimLead = 0.4f, aimClamp = 100f,
        raidSpread = true,
        snipeInterval = 3.2f,
        raidChance = 0.26f,
        respawnGrace = 1.25f,
    ),
    HARD(
        label = "HARD",
        diveInterval = 0.95f, intervalRamp = 0.1f, minInterval = 0.45f,
        divers = 6, diversCap = 9,
        diveSpeed = 200f, diveSpeedCap = 280f,
        steer = 170f, steerCap = 220f, steerCutoff = 80f,
        emberSpeed = 275f, emberSpeedCap = 340f,
        minShots = 2, shots = 4,
        aimAccuracy = 1f, aimLead = 0.7f, aimClamp = 120f,
        raidSpread = true,
        snipeInterval = 1.2f,
        raidChance = 0.3f,
        respawnGrace = 1.0f,
    ),
}
