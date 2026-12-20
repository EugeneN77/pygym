package com.hivesiege.game.engine

enum class ShotKind { PLAYER, ZIGZAG, AIMED, FAST }

class Shot(var x: Float, var y: Float, val vx: Float, val vy: Float, val kind: ShotKind) {
    var age = 0f
    var dead = false
}

class Player {
    var x = Config.W / 2
}

class Particle(var x: Float, var y: Float, val vx: Float, val vy: Float, var life: Float, val kind: Int) {
    val maxLife = life
}

/** Particle kinds, used by the renderer for colour. 0..2 are drone tiers. */
object ParticleKind {
    const val PLAYER = 3
    const val COMET = 4
    const val SPARK = 5
}
