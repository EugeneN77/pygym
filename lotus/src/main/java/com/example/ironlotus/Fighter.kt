package com.example.ironlotus

enum class FState { IDLE, WALK, CROUCH, GUARD, JUMP, ATTACK, HITSTUN, BLOCKSTUN, DOWN, KO, WIN }

enum class Stance { STAND, CROUCH, AIR }

/** One fighter: reads an [Input] each frame and moves by the shared rules. [Match] resolves contact between two. */
class Fighter(val spec: CharacterSpec, var x: Float, var facing: Int) {
    var y = 0f
    var vx = 0f
    var vy = 0f
    var hp = MAX_HP
    var state = FState.IDLE
        private set

    /** Frames spent in the current state. */
    var timer = 0
        private set
    var move: Move? = null
        private set
    var moveHit = false
    var crouched = false
        private set
    var holdBack = false
        private set
    var won = false
    var specialStarted = false
    private var stun = 0
    private var downTimer = 0
    private var airAttackUsed = false
    private var prevPunch = false
    private var prevKick = false
    private var prevSpecial = false

    val airborne: Boolean get() = y > 0f || vy > 0f
    val stance: Stance get() = when {
        airborne -> Stance.AIR
        crouched -> Stance.CROUCH
        else -> Stance.STAND
    }
    val bodyHeight: Float get() = when (stance) {
        Stance.STAND -> STAND_H
        Stance.CROUCH -> CROUCH_H
        Stance.AIR -> AIR_H
    }
    val invulnerable: Boolean get() =
        state == FState.DOWN || state == FState.KO || (state == FState.ATTACK && move?.teleport == true)
    val parrying: Boolean get() = active && move?.parry == true
    val active: Boolean get() {
        val m = move ?: return false
        return state == FState.ATTACK && timer >= m.startup && timer < m.startup + m.active
    }
    private val free: Boolean get() =
        state == FState.IDLE || state == FState.WALK || state == FState.CROUCH || state == FState.GUARD

    private fun enter(s: FState) {
        if (state != s) {
            state = s
            timer = 0
        }
    }

    /** Reads this frame's [input]; [threat] says the opponent is attacking nearby, so holding back guards. */
    fun control(input: Input, threat: Boolean) {
        val pressP = input.punch && !prevPunch
        val pressK = input.kick && !prevKick
        val pressS = input.special && !prevSpecial
        prevPunch = input.punch
        prevKick = input.kick
        prevSpecial = input.special
        holdBack = input.h != 0 && input.h == -facing

        when (state) {
            FState.ATTACK -> {
                if (timer < move!!.total) return
                move = null
                if (airborne) {
                    enter(FState.JUMP)
                    return
                }
                enter(FState.IDLE)
            }
            FState.HITSTUN, FState.BLOCKSTUN -> if (stun > 0) return else enter(FState.IDLE)
            FState.JUMP -> {
                if (!airAttackUsed && (pressP || pressK)) {
                    spec.moveFor(if (pressK) Btn.KICK else Btn.PUNCH, Stick.AIR)?.let {
                        airAttackUsed = true
                        start(it)
                    }
                }
                return
            }
            else -> Unit
        }
        if (!free) return
        if (won) {
            crouched = false
            vx = 0f
            enter(FState.WIN)
            return
        }
        val stick = when {
            input.v < 0 -> Stick.DOWN
            input.h == facing -> Stick.FORWARD
            else -> Stick.NEUTRAL
        }
        when {
            pressS && spec.specials.isNotEmpty() -> spec.specialFor(stick)?.let {
                start(it)
                specialStarted = true
            }
            pressP || pressK -> spec.moveFor(if (pressK) Btn.KICK else Btn.PUNCH, stick)?.let { start(it) }
            input.v > 0 -> {
                crouched = false
                airAttackUsed = false
                vy = spec.jumpVy
                vx = input.h * spec.jumpVx
                enter(FState.JUMP)
            }
            input.v < 0 -> {
                crouched = true
                vx = 0f
                enter(if (holdBack && threat) FState.GUARD else FState.CROUCH)
            }
            holdBack && threat -> {
                crouched = false
                vx = 0f
                enter(FState.GUARD)
            }
            input.h != 0 -> {
                crouched = false
                vx = input.h * if (input.h == facing) spec.walk else spec.backWalk
                enter(FState.WALK)
            }
            else -> {
                crouched = false
                vx = 0f
                enter(FState.IDLE)
            }
        }
    }

    private fun start(m: Move) {
        move = m
        moveHit = false
        crouched = m.crouch
        if (!m.air) vx = 0f
        if (m.launch > 0f) {
            vy = m.launch
            vx = facing * m.lunge
        }
        state = FState.ATTACK
        timer = 0
    }

    /** Answers a parried strike with [m], which has already landed. */
    fun counter(m: Move) {
        start(m)
        moveHit = true
    }

    /** Reappears at [nx] facing [dir]. */
    fun appear(nx: Float, dir: Int) {
        x = nx
        facing = dir
    }

    /** Moves the fighter one frame and counts down stun. */
    fun physics() {
        when (state) {
            FState.HITSTUN, FState.BLOCKSTUN -> if (stun > 0) stun--
            FState.DOWN -> if (!airborne && --downTimer <= 0) enter(FState.IDLE)
            FState.ATTACK -> {
                val m = move!!
                if (m.lunge > 0f && !m.air) vx = if (timer < m.startup + m.active) facing * m.lunge else 0f
            }
            else -> Unit
        }
        if (airborne) {
            x += vx
            y += vy
            vy -= GRAVITY
            if (y <= 0f) {
                y = 0f
                vy = 0f
                land()
            }
        } else {
            x += vx
            if (state == FState.HITSTUN || state == FState.BLOCKSTUN || state == FState.DOWN || state == FState.KO) {
                vx *= FRICTION
            }
        }
    }

    private fun land() {
        airAttackUsed = false
        when (state) {
            FState.JUMP -> {
                vx = 0f
                enter(FState.IDLE)
            }
            FState.ATTACK -> if (move?.air == true) {
                move = null
                vx = 0f
                enter(FState.IDLE)
            }
            FState.DOWN -> {
                vx *= 0.5f
                downTimer = DOWN_FRAMES
            }
            FState.KO -> vx *= 0.5f
            else -> Unit
        }
    }

    /** Whether a strike in [zone] is guarded right now. */
    fun guards(zone: Zone): Boolean {
        if (!holdBack || airborne) return false
        if (!free && state != FState.BLOCKSTUN) return false
        return if (crouched) zone == Zone.MID || zone == Zone.LOW else zone != Zone.LOW
    }

    /** Takes [damage], pushed in direction [dir]. */
    fun hurt(damage: Int, dir: Int, knockdown: Boolean) {
        hp = (hp - damage).coerceAtLeast(0)
        move = null
        crouched = false
        when {
            hp == 0 -> {
                enter(FState.KO)
                vy = 3f
                vx = dir * 1.5f
            }
            knockdown || airborne -> {
                enter(FState.DOWN)
                vy = maxOf(vy, if (airborne) 1.5f else 2.5f)
                vx = dir * 1.5f
                downTimer = DOWN_FRAMES
            }
            else -> {
                state = FState.HITSTUN
                timer = 0
                stun = HITSTUN_FRAMES
                vx = dir * 2f
            }
        }
    }

    /** Guards a strike, pushed in direction [dir]. */
    fun block(dir: Int) {
        state = FState.BLOCKSTUN
        timer = 0
        stun = BLOCKSTUN_FRAMES
        vx = dir * 1.5f
    }

    /** Called once at the end of every match step. */
    fun tick() {
        timer++
    }
}
