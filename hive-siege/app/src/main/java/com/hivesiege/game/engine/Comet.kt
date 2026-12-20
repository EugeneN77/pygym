package com.hivesiege.game.engine

enum class PowerUp { SPREAD, RAPID, REPAIR }

/** The courier comet that crosses the top of the screen. dir = +1 moves right, -1 moves left. */
class Comet(var x: Float, val dir: Int) {
    val y = Config.COMET_Y
    var age = 0f
}

class Pickup(var x: Float, var y: Float, val type: PowerUp)
