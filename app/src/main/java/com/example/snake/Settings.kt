package com.example.snake

enum class Edges { WALLS, WRAP }

/** Everything the player can change. Defaults match the original game. */
data class Settings(
    val speed: Int = 3,
    val edges: Edges = Edges.WALLS,
    val vibrate: Boolean = true,
    val controls: ControlMode = ControlMode.DPAD,
    val sound: Boolean = true,
) {
    companion object {
        const val SPEED_LEVELS = 5
    }
}
