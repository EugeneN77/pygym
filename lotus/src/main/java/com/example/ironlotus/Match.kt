package com.example.ironlotus

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.random.Random

/** One bout between [player] and [enemy]. Call [step] 60 times a second with each side's input. */
class Match(val player: Fighter, val enemy: Fighter, val rng: Random) {
    var timerFrames = ROUND_FRAMES
    var result: Winner? = null
        private set

    /** Everything that happened since the bout began. */
    val events = mutableListOf<Event>()

    /** What happened during the last [step]. */
    val frameEvents = mutableListOf<Event>()
    val projectiles = mutableListOf<Projectile>()
    var frame = 0
        private set

    fun foeOf(f: Fighter): Fighter = if (f === player) enemy else player

    fun step(pIn: Input, eIn: Input) {
        frameEvents.clear()
        frame++
        if (result == null && timerFrames > 0 && --timerFrames == 0) timeOver()
        val live = result == null
        val pThreat = threatTo(player)
        val eThreat = threatTo(enemy)
        player.control(if (live) pIn else Input.NONE, pThreat)
        enemy.control(if (live) eIn else Input.NONE, eThreat)
        for (f in listOf(player, enemy)) if (f.specialStarted) {
            f.specialStarted = false
            emit(Event.Special(f))
        }
        player.physics()
        enemy.physics()
        teleport(player)
        teleport(enemy)
        if (live) {
            val a = contact(player, enemy)
            val b = contact(enemy, player)
            a?.invoke()
            b?.invoke()
        }
        updateProjectiles(live)
        separate()
        face(player, enemy)
        face(enemy, player)
        if (result == null) checkKo()
        player.tick()
        enemy.tick()
    }

    private fun emit(e: Event) {
        events += e
        frameEvents += e
    }

    private fun timeOver() {
        emit(Event.TimeOver)
        decide(if (player.hp > enemy.hp) Winner.PLAYER else Winner.ENEMY)
    }

    private fun decide(w: Winner) {
        result = w
        (if (w == Winner.PLAYER) player else enemy).won = true
    }

    private fun checkKo() {
        if (player.hp > 0 && enemy.hp > 0) return
        if (player.hp == 0) emit(Event.Ko(player))
        if (enemy.hp == 0) emit(Event.Ko(enemy))
        decide(if (enemy.hp == 0 && player.hp > 0) Winner.PLAYER else Winner.ENEMY)
    }

    /** True when [me]'s opponent is attacking close enough that holding back should guard. */
    private fun threatTo(me: Fighter): Boolean {
        val foe = foeOf(me)
        val m = foe.move
        if (foe.state == FState.ATTACK && m != null && m.shot == null && foe.timer < m.startup + m.active &&
            abs(foe.x - me.x) < m.reach + 40f
        ) return true
        return projectiles.any { p ->
            p.alive && p.owner === foe && (me.x - p.x) * p.dir > -BODY_HALF && abs(me.x - p.x) < 90f
        }
    }

    /** Spans overlap: an attack centred at [h] ± [span] against a body from [bottom] to [top]. */
    private fun overlaps(h: Float, span: Float, bottom: Float, top: Float) = h + span >= bottom && h - span <= top

    private fun contact(a: Fighter, d: Fighter): (() -> Unit)? {
        val m = a.move ?: return null
        if (!a.active || a.moveHit || m.shot != null || m.reach <= 0f || d.invulnerable) return null
        val dx = (d.x - a.x) * a.facing
        if (dx < -BODY_HALF || dx > m.reach + BODY_HALF) return null
        if (!overlaps(a.y + m.height, m.span, d.y, d.y + d.bodyHeight)) return null
        val hx = a.x + a.facing * minOf(m.reach, dx.coerceAtLeast(0f))
        val hy = a.y + m.height
        if (d.parrying && m.zone != Zone.LOW) {
            return {
                a.moveHit = true
                val counter = Roster.COUNTER
                val dmg = (d.move!!.damage * d.spec.power).roundToInt()
                d.counter(counter)
                a.hurt(dmg, d.facing, false)
                emit(Event.Hit(d, a, counter, dmg, hx, hy))
            }
        }
        return if (d.guards(m.zone)) {
            {
                a.moveHit = true
                d.block(a.facing)
                emit(Event.Block(a, d, hx, hy))
            }
        } else {
            {
                a.moveHit = true
                val dmg = (m.damage * a.spec.power).roundToInt().coerceAtLeast(1)
                d.hurt(dmg, a.facing, m.knockdown)
                emit(Event.Hit(a, d, m, dmg, hx, hy))
            }
        }
    }

    /** A vanishing fighter reappears behind its opponent at the end of startup. */
    private fun teleport(f: Fighter) {
        val m = f.move ?: return
        if (f.state != FState.ATTACK || !m.teleport || f.timer != m.startup) return
        val foe = foeOf(f)
        val nx = (foe.x - foe.facing * 22f).coerceIn(WALL, WORLD_W - WALL)
        f.appear(nx, if (foe.x >= nx) 1 else -1)
    }

    private fun updateProjectiles(live: Boolean) {
        for (f in listOf(player, enemy)) {
            val m = f.move ?: continue
            if (f.state == FState.ATTACK && m.shot != null && f.timer == m.startup) {
                projectiles += Projectile(f, m, f.x + f.facing * 12f, f.facing)
                emit(Event.Throw(f))
            }
        }
        for (p in projectiles) {
            if (!p.alive) continue
            p.x += p.dir * p.shot.speed
            p.age++
            val t = foeOf(p.owner)
            if (live && !t.invulnerable && abs(p.x - t.x) <= BODY_HALF + 4f &&
                overlaps(p.y, 3f, t.y, t.y + t.bodyHeight)
            ) {
                p.alive = false
                if (t.guards(p.move.zone)) {
                    t.block(p.dir)
                    emit(Event.Block(p.owner, t, p.x, p.y))
                } else {
                    val dmg = (p.move.damage * p.owner.spec.power).roundToInt().coerceAtLeast(1)
                    t.hurt(dmg, p.dir, p.move.knockdown)
                    emit(Event.Hit(p.owner, t, p.move, dmg, p.x, p.y))
                }
            }
            if (p.x < -16f || p.x > WORLD_W + 16f) p.alive = false
        }
        projectiles.removeAll { !it.alive }
    }

    private fun separate() {
        val a = player
        val b = enemy
        val stacked = abs(a.y - b.y) < 30f
        if (stacked) {
            val dx = b.x - a.x
            val overlap = PUSH_DIST - abs(dx)
            if (overlap > 0f) {
                val dir = when {
                    dx > 0f -> 1f
                    dx < 0f -> -1f
                    a.x > WORLD_W / 2 -> 1f
                    else -> -1f
                }
                a.x -= dir * overlap / 2
                b.x += dir * overlap / 2
            }
        }
        a.x = a.x.coerceIn(WALL, WORLD_W - WALL)
        b.x = b.x.coerceIn(WALL, WORLD_W - WALL)
        if (stacked && abs(b.x - a.x) < PUSH_DIST - 0.001f) {
            val dir = if (b.x >= a.x) 1f else -1f
            if (a.x <= WALL || a.x >= WORLD_W - WALL) b.x = a.x + dir * PUSH_DIST else a.x = b.x - dir * PUSH_DIST
        }
    }

    private fun face(f: Fighter, foe: Fighter) {
        if (f.airborne) return
        if (f.state != FState.IDLE && f.state != FState.WALK && f.state != FState.CROUCH && f.state != FState.GUARD) return
        if (foe.x > f.x) f.facing = 1 else if (foe.x < f.x) f.facing = -1
    }
}
