package com.hivesiege.game.engine

/** All tuning values. Units are logical playfield units (224 x 288), time in seconds. */
object Config {
    const val W = 224f
    const val H = 288f
    const val HUD_BOTTOM = 26f

    // Formation
    const val ROWS = 5
    const val COLS = 11
    val ROW_POINTS = intArrayOf(30, 20, 20, 10, 10)
    const val CELL_W = 16f
    const val CELL_H = 16f
    const val ENEMY_W = 12f
    const val ENEMY_H = 8f
    const val STEP_X = 2f
    const val DROP_Y = 8f
    const val EDGE_MARGIN = 4f
    const val STEP_TIME_PER_ENEMY = 0.016f
    const val MIN_STEP_TIME = 1f / 60f
    const val WAVE1_START_Y = 64f
    const val WAVE_START_STEP = 8f
    const val WAVE_START_MAX = 120f

    // Barriers
    const val BARRIER_COUNT = 4
    const val BARRIER_TOP = 212f
    const val BARRIER_COLS = 11
    const val BARRIER_ROWS = 8
    const val BARRIER_CELL = 2f
    const val BARRIER_W = BARRIER_COLS * BARRIER_CELL
    const val BARRIER_H = BARRIER_ROWS * BARRIER_CELL
    const val INVASION_Y = BARRIER_TOP + BARRIER_H

    // Player
    const val PLAYER_Y = 246f
    const val PLAYER_W = 13f
    const val PLAYER_H = 8f
    const val GROUND_Y = 258f
    const val START_LIVES = 3
    const val EXTRA_LIFE_SCORE = 1500

    // Shots
    const val PLAYER_SHOT_SPEED = 240f
    const val RAPID_SHOT_SPEED = 320f
    const val RAPID_COOLDOWN = 0.12f
    const val RAPID_MAX_SHOTS = 3
    const val SPREAD_VX = 60f
    const val ENEMY_SHOT_SPEED = 80f
    const val FAST_SHOT_SPEED = 120f
    const val MAX_ENEMY_SHOTS = 3
    const val FIRST_ENEMY_FIRE_DELAY = 1.2f

    // Courier comet & power-ups
    const val COMET_INTERVAL = 25f
    const val COMET_SPEED = 40f
    const val COMET_Y = 36f
    const val COMET_W = 16f
    const val COMET_H = 7f
    const val COMET_MIN_ALIVE = 8
    val COMET_POINTS = intArrayOf(50, 100, 150, 300)
    const val PICKUP_SPEED = 50f
    const val PICKUP_SIZE = 8f
    const val POWER_DURATION = 10f

    // State timing
    const val DYING_TIME = 1.5f
    const val WAVE_CLEAR_TIME = 2f
    const val GAME_OVER_LOCK = 1f
}
