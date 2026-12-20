package com.pygym.spirewarden.core

/**
 * The four kinds of gargoyle in the flock, top row to bottom.
 * Points are awarded for a perched kill or a diving kill.
 */
enum class EnemyKind(val perchPts: Int, val divePts: Int, val radius: Float, val scale: Float) {
    BAT(30, 60, 10f, 1.0f),
    IMP(40, 80, 10f, 1.0f),
    HORNED(50, 100, 11f, 1.1f),
    DREAD(60, 150, 13f, 1.3f),
}

enum class EState { PERCHED, PEEL, DIVE, RETURN, DEAD }

class Enemy(val kind: EnemyKind, val row: Int, val col: Int) {
    var state = EState.PERCHED
    var x = 0f
    var y = 0f
    var vx = 0f
    var vy = 0f
    /** Sprite rotation in degrees; 0 = upright, facing the player. */
    var angle = 0f
    /** Time in the current state, seconds. */
    var t = 0f

    // Peel-off loop origin and direction.
    var ox = 0f
    var oy = 0f
    var peelDir = 1

    var shotsLeft = 0
    var nextShotY = 0f
    var wobblePhase = 0f
    val flapPhase = (row * 7 + col * 3) * 0.37f

    // Raid formation: escorts follow a leader at an offset.
    var leader: Enemy? = null
    var offX = 0f
    var offY = 0f
    /** For a raid leader: escorts shot down before the leader itself. */
    var escortsKilledFirst = 0

    val alive: Boolean get() = state != EState.DEAD
    val diving: Boolean get() = state == EState.PEEL || state == EState.DIVE || state == EState.RETURN
}

class Ember(var x: Float, var y: Float, var vx: Float, var vy: Float)

class Particle {
    var active = false
    var x = 0f
    var y = 0f
    var vx = 0f
    var vy = 0f
    var life = 0f
    var maxLife = 1f
    var size = 2f
    var color = 0
}

class Ring(var x: Float, var y: Float, var maxR: Float, var life: Float, val maxLife: Float, val color: Int)

class Popup(var x: Float, var y: Float, val text: String, var life: Float, val color: Int)

class Rune(var x: Float, var y: Float, var t: Float = 0f)
