package com.example.ironlotus

/** World and rule constants. The world is 240 px wide with the floor at y = 0 (y grows upward). */
const val FPS = 60
const val WORLD_W = 240f
const val WALL = 12f
const val MAX_HP = 100
const val ROUND_FRAMES = 60 * FPS
const val PUSH_DIST = 14f
const val BODY_HALF = 6f
const val GRAVITY = 0.22f
const val FRICTION = 0.8f
const val HITSTUN_FRAMES = 16
const val BLOCKSTUN_FRAMES = 8
const val DOWN_FRAMES = 40

/** Body heights used for hit checks, by stance. */
const val STAND_H = 44f
const val CROUCH_H = 28f
const val AIR_H = 36f

/** Where an attack lands; [height] is the centre of the strike above the attacker's feet. */
enum class Zone(val height: Float) { HIGH(36f), MID(24f), LOW(6f), AIR(14f) }

enum class Btn { PUNCH, KICK }

/** Stick position relative to the fighter's facing when a button is pressed. */
enum class Stick { NEUTRAL, FORWARD, DOWN, AIR }

data class MoveKey(val btn: Btn, val stick: Stick)

/** One frame of controls. [h]/[v] are -1, 0 or 1 in world terms (h = 1 is right, v = 1 is up); buttons are "held". */
data class Input(
    val h: Int = 0,
    val v: Int = 0,
    val punch: Boolean = false,
    val kick: Boolean = false,
    val special: Boolean = false,
) {
    companion object {
        val NONE = Input()
    }
}

enum class Pose {
    IDLE, WALK, CROUCH, GUARD, CROUCH_GUARD, JUMP,
    PUNCH_MID, PUNCH_HIGH, PUNCH_LOW, KICK_MID, KICK_HIGH, SWEEP, AIR_PUNCH, FLY_KICK,
    HIT, DOWN, KO, WIN,
    PARRY, PALM, KNEE, LUNGE, THROW, CHI, VANISH,
}

/** A thrown object: travels at [speed] px/frame, centred [height] px above the floor. */
data class Shot(val speed: Float, val height: Float, val kind: Int = 0)

data class Move(
    val pose: Pose,
    val zone: Zone,
    val startup: Int,
    val active: Int,
    val recovery: Int,
    val reach: Float,
    val damage: Int,
    val score: Int,
    val height: Float = zone.height,
    val span: Float = 6f,
    val crouch: Boolean = false,
    val air: Boolean = false,
    val knockdown: Boolean = false,
    val lunge: Float = 0f,
    val shot: Shot? = null,
    /** Upward speed for a leaping move (it becomes an air move). */
    val launch: Float = 0f,
    /** While active, catches any non-low strike and answers with a counter. */
    val parry: Boolean = false,
    /** Vanishes during startup and reappears behind the opponent. */
    val teleport: Boolean = false,
) {
    val total: Int get() = startup + active + recovery
}

enum class Winner { PLAYER, ENEMY }

sealed class Event {
    class Hit(val attacker: Fighter, val defender: Fighter, val move: Move, val damage: Int, val x: Float, val y: Float) : Event()
    class Block(val attacker: Fighter, val defender: Fighter, val x: Float, val y: Float) : Event()
    class Throw(val owner: Fighter) : Event()
    class Special(val owner: Fighter) : Event()
    class Ko(val loser: Fighter) : Event()
    object TimeOver : Event()
}

/** A projectile in flight. */
class Projectile(val owner: Fighter, val move: Move, var x: Float, val dir: Int) {
    val shot: Shot = move.shot!!
    val y: Float get() = shot.height
    var age = 0
    var alive = true
}
