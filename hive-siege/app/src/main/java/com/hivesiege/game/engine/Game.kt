package com.hivesiege.game.engine

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.random.Random

enum class GameState { TITLE, PLAYING, DYING, WAVE_CLEAR, GAME_OVER }

enum class GameEvent {
    SHOOT, ENEMY_KILLED, PLAYER_HIT, COMET_APPEAR, COMET_KILLED, POWER_UP,
    MARCH_A, MARCH_B, WAVE_CLEAR, GAME_OVER, EXTRA_LIFE, BARRIER_HIT,
}

/** All game rules and state. No Android dependencies: driven by update(), press(), release(), moveBy(). */
class Game(private val rng: Random = Random.Default, highScore: Int = 0) {
    var state = GameState.TITLE
        private set
    var score = 0
    var highScore = highScore
        private set
    var lives = Config.START_LIVES
    var wave = 1
        private set

    var formation = Formation(waveStartY(1))
        private set
    val barriers: List<Barrier> = List(Config.BARRIER_COUNT) { i ->
        val cx = Config.W * (i + 1) / (Config.BARRIER_COUNT + 1)
        Barrier(cx - Config.BARRIER_W / 2, Config.BARRIER_TOP)
    }
    val player = Player()
    val playerShots = mutableListOf<Shot>()
    val enemyShots = mutableListOf<Shot>()
    val particles = mutableListOf<Particle>()
    var comet: Comet? = null
    var pickup: Pickup? = null
    var power: PowerUp? = null
        private set
    var powerTime = 0f
        private set

    /** Seconds spent in the current state. */
    var stateTime = 0f
        private set
    /** Total time, for animation. */
    var clock = 0f
        private set

    private var firing = false
    private var extraLifeGiven = false
    private var cometTimer = Config.COMET_INTERVAL
    private var enemyFireTimer = Config.FIRST_ENEMY_FIRE_DELAY
    private var rapidCooldown = 0f
    private var shotKindIndex = 0
    private val events = mutableListOf<GameEvent>()

    fun drainEvents(): List<GameEvent> {
        if (events.isEmpty()) return emptyList()
        val out = events.toList()
        events.clear()
        return out
    }

    fun startGame() {
        score = 0
        lives = Config.START_LIVES
        wave = 1
        extraLifeGiven = false
        power = null
        powerTime = 0f
        startWave()
    }

    private fun startWave() {
        formation = Formation(waveStartY(wave))
        barriers.forEach { it.repair() }
        playerShots.clear()
        enemyShots.clear()
        comet = null
        pickup = null
        player.x = Config.W / 2
        cometTimer = Config.COMET_INTERVAL
        enemyFireTimer = Config.FIRST_ENEMY_FIRE_DELAY
        setState(GameState.PLAYING)
    }

    private fun setState(s: GameState) {
        state = s
        stateTime = 0f
    }

    fun press() {
        firing = true
        when (state) {
            GameState.TITLE -> startGame()
            GameState.GAME_OVER -> if (stateTime >= Config.GAME_OVER_LOCK) startGame()
            else -> Unit
        }
    }

    fun release() {
        firing = false
    }

    fun moveBy(dx: Float) {
        if (state != GameState.PLAYING && state != GameState.WAVE_CLEAR) return
        val half = Config.PLAYER_W / 2 + 2f
        player.x = (player.x + dx).coerceIn(half, Config.W - half)
    }

    fun update(dt: Float) {
        clock += dt
        stateTime += dt
        updateParticles(dt)
        when (state) {
            GameState.TITLE, GameState.GAME_OVER -> Unit
            GameState.PLAYING -> updatePlaying(dt)
            GameState.DYING -> {
                updatePlayerShots(dt)
                if (stateTime >= Config.DYING_TIME) {
                    if (lives <= 0) gameOver() else {
                        player.x = Config.W / 2
                        setState(GameState.PLAYING)
                    }
                }
            }
            GameState.WAVE_CLEAR -> {
                updatePlayerShots(dt)
                if (stateTime >= Config.WAVE_CLEAR_TIME) {
                    wave++
                    startWave()
                }
            }
        }
    }

    private fun updatePlaying(dt: Float) {
        if (power != null) {
            powerTime -= dt
            if (powerTime <= 0f) {
                power = null
                powerTime = 0f
            }
        }
        rapidCooldown -= dt

        if (formation.update(dt)) {
            events += if (formation.frame == 0) GameEvent.MARCH_A else GameEvent.MARCH_B
            eraseBarriersUnderFormation()
        }
        if (formation.lowestBottom() >= Config.INVASION_Y) {
            explode(player.x, Config.PLAYER_Y, ParticleKind.PLAYER, 30)
            events += GameEvent.PLAYER_HIT
            lives = 0
            gameOver()
            return
        }

        if (firing) tryFire()
        updatePlayerShots(dt)
        if (formation.aliveCount == 0) {
            events += GameEvent.WAVE_CLEAR
            enemyShots.clear()
            setState(GameState.WAVE_CLEAR)
            return
        }
        updateEnemyFire(dt)
        updateEnemyShots(dt)
        updateComet(dt)
        updatePickup(dt)
    }

    private fun gameOver() {
        highScore = max(highScore, score)
        firing = false
        events += GameEvent.GAME_OVER
        setState(GameState.GAME_OVER)
    }

    // ---- player fire -------------------------------------------------------------------------

    private fun tryFire() {
        val y = Config.PLAYER_Y - Config.PLAYER_H / 2
        when (power) {
            PowerUp.RAPID -> {
                if (playerShots.size >= Config.RAPID_MAX_SHOTS || rapidCooldown > 0f) return
                playerShots += Shot(player.x, y, 0f, -Config.RAPID_SHOT_SPEED, ShotKind.PLAYER)
                rapidCooldown = Config.RAPID_COOLDOWN
            }
            PowerUp.SPREAD -> {
                if (playerShots.isNotEmpty()) return
                for (vx in floatArrayOf(-Config.SPREAD_VX, 0f, Config.SPREAD_VX)) {
                    playerShots += Shot(player.x, y, vx, -Config.PLAYER_SHOT_SPEED, ShotKind.PLAYER)
                }
            }
            else -> {
                if (playerShots.isNotEmpty()) return
                playerShots += Shot(player.x, y, 0f, -Config.PLAYER_SHOT_SPEED, ShotKind.PLAYER)
            }
        }
        events += GameEvent.SHOOT
    }

    private fun updatePlayerShots(dt: Float) {
        for (s in playerShots) {
            val oldY = s.y
            s.x += s.vx * dt
            s.y += s.vy * dt
            s.age += dt
            if (s.y < Config.HUD_BOTTOM || s.x < 0f || s.x > Config.W) {
                s.dead = true
                continue
            }
            // Courier comet
            comet?.let { c ->
                if (abs(s.x - c.x) <= Config.COMET_W / 2 && s.y <= c.y + Config.COMET_H / 2 && oldY >= c.y - Config.COMET_H / 2) {
                    s.dead = true
                    killComet(c)
                }
            }
            if (s.dead) continue
            // Drones
            if (state == GameState.PLAYING) {
                formation.hit(s.x, s.y, oldY)?.let { (r, c) ->
                    s.dead = true
                    killEnemy(r, c)
                }
            }
            if (s.dead) continue
            // Barriers
            for (b in barriers) {
                val hitY = b.firstHit(s.x, oldY, s.y) ?: continue
                b.damage(s.x, hitY, rng)
                s.dead = true
                events += GameEvent.BARRIER_HIT
                break
            }
            if (s.dead) continue
            // Shot-vs-shot
            for (e in enemyShots) {
                if (!e.dead && abs(e.x - s.x) <= 3f && e.y >= s.y - 2f && e.y <= oldY + 4f) {
                    e.dead = true
                    s.dead = true
                    explode(s.x, s.y, ParticleKind.SPARK, 6)
                    break
                }
            }
        }
        playerShots.removeAll { it.dead }
    }

    private fun killEnemy(row: Int, col: Int) {
        formation.kill(row, col)
        addScore(Config.ROW_POINTS[row])
        explode(formation.x(col), formation.y(row), tierOf(row), 12)
        events += GameEvent.ENEMY_KILLED
    }

    private fun killComet(c: Comet) {
        addScore(Config.COMET_POINTS[rng.nextInt(Config.COMET_POINTS.size)])
        explode(c.x, c.y, ParticleKind.COMET, 20)
        pickup = Pickup(c.x, c.y, PowerUp.entries[rng.nextInt(PowerUp.entries.size)])
        comet = null
        events += GameEvent.COMET_KILLED
    }

    private fun addScore(points: Int) {
        score += points
        if (!extraLifeGiven && score >= Config.EXTRA_LIFE_SCORE) {
            extraLifeGiven = true
            lives++
            events += GameEvent.EXTRA_LIFE
        }
        if (score > highScore) highScore = score
    }

    // ---- enemy fire -----------------------------------------------------------------------------

    private fun enemyFireInterval(): Float {
        val thinned = 1f - formation.aliveCount / (Config.ROWS * Config.COLS).toFloat()
        return max(0.3f, 0.9f - 0.05f * (wave - 1) - 0.3f * thinned)
    }

    private fun updateEnemyFire(dt: Float) {
        enemyFireTimer -= dt
        if (enemyFireTimer > 0f) return
        enemyFireTimer = enemyFireInterval()
        if (enemyShots.size >= Config.MAX_ENEMY_SHOTS) return

        val kind = KINDS[shotKindIndex]
        shotKindIndex = (shotKindIndex + 1) % KINDS.size
        val col = when (kind) {
            ShotKind.AIMED -> nearestLiveColumn(player.x)
            else -> randomLiveColumn()
        } ?: return
        val row = formation.lowestInColumn(col)
        val speed = if (kind == ShotKind.FAST) Config.FAST_SHOT_SPEED else Config.ENEMY_SHOT_SPEED
        enemyShots += Shot(formation.x(col), formation.y(row) + Config.ENEMY_H / 2, 0f, speed, kind)
    }

    private fun randomLiveColumn(): Int? {
        val cols = (0 until Config.COLS).filter { formation.lowestInColumn(it) >= 0 }
        return if (cols.isEmpty()) null else cols[rng.nextInt(cols.size)]
    }

    private fun nearestLiveColumn(x: Float): Int? =
        (0 until Config.COLS).filter { formation.lowestInColumn(it) >= 0 }
            .minByOrNull { abs(formation.x(it) - x) }

    private fun updateEnemyShots(dt: Float) {
        for (s in enemyShots) {
            if (s.dead) continue
            val oldY = s.y
            s.y += s.vy * dt
            s.age += dt
            if (s.y >= Config.GROUND_Y) {
                s.dead = true
                explode(s.x, Config.GROUND_Y, ParticleKind.SPARK, 4)
                continue
            }
            for (b in barriers) {
                val hitY = b.firstHit(s.x, oldY, s.y) ?: continue
                b.damage(s.x, hitY, rng)
                s.dead = true
                events += GameEvent.BARRIER_HIT
                break
            }
            if (s.dead) continue
            val top = Config.PLAYER_Y - Config.PLAYER_H / 2
            val bottom = Config.PLAYER_Y + Config.PLAYER_H / 2
            if (abs(s.x - player.x) <= Config.PLAYER_W / 2 && s.y >= top && oldY <= bottom) {
                s.dead = true
                playerHit()
                break
            }
        }
        enemyShots.removeAll { it.dead }
    }

    private fun playerHit() {
        lives--
        explode(player.x, Config.PLAYER_Y, ParticleKind.PLAYER, 30)
        events += GameEvent.PLAYER_HIT
        enemyShots.clear()
        power = null
        powerTime = 0f
        setState(GameState.DYING)
    }

    // ---- comet & pickups ------------------------------------------------------------------------

    private fun updateComet(dt: Float) {
        val c = comet
        if (c == null) {
            cometTimer -= dt
            if (cometTimer <= 0f) {
                cometTimer = Config.COMET_INTERVAL
                if (formation.aliveCount >= Config.COMET_MIN_ALIVE && pickup == null) {
                    val dir = if (rng.nextBoolean()) 1 else -1
                    val startX = if (dir == 1) -Config.COMET_W else Config.W + Config.COMET_W
                    comet = Comet(startX, dir)
                    events += GameEvent.COMET_APPEAR
                }
            }
            return
        }
        c.x += c.dir * Config.COMET_SPEED * dt
        c.age += dt
        if (c.x < -Config.COMET_W * 2 || c.x > Config.W + Config.COMET_W * 2) comet = null
    }

    private fun updatePickup(dt: Float) {
        val p = pickup ?: return
        p.y += Config.PICKUP_SPEED * dt
        val reach = (Config.PLAYER_W + Config.PICKUP_SIZE) / 2
        if (abs(p.x - player.x) <= reach && abs(p.y - Config.PLAYER_Y) <= (Config.PLAYER_H + Config.PICKUP_SIZE) / 2) {
            applyPower(p.type)
            pickup = null
        } else if (p.y > Config.GROUND_Y) {
            pickup = null
        }
    }

    private fun applyPower(type: PowerUp) {
        events += GameEvent.POWER_UP
        if (type == PowerUp.REPAIR) {
            barriers.forEach { it.repair() }
            return
        }
        power = type
        powerTime = Config.POWER_DURATION
    }

    private fun eraseBarriersUnderFormation() {
        val f = formation
        if (f.lowestBottom() < Config.BARRIER_TOP) return
        for (r in 0 until Config.ROWS) for (c in 0 until Config.COLS) {
            if (!f.isAlive(r, c)) continue
            val l = f.x(c) - Config.ENEMY_W / 2
            val t = f.y(r) - Config.ENEMY_H / 2
            for (b in barriers) b.erase(l, t, l + Config.ENEMY_W, t + Config.ENEMY_H)
        }
    }

    // ---- particles ------------------------------------------------------------------------------

    private fun explode(x: Float, y: Float, kind: Int, count: Int) {
        repeat(count) {
            val a = rng.nextFloat() * 6.2832f
            val sp = 20f + rng.nextFloat() * 60f
            particles += Particle(x, y, cos(a) * sp, sin(a) * sp, 0.4f + rng.nextFloat() * 0.5f, kind)
        }
    }

    private fun updateParticles(dt: Float) {
        for (p in particles) {
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.life -= dt
        }
        particles.removeAll { it.life <= 0f }
    }

    companion object {
        private val KINDS = arrayOf(ShotKind.ZIGZAG, ShotKind.AIMED, ShotKind.FAST)

        /** Drone tier (0 top/diamond, 1 hexagon, 2 tri-wing) for a row. */
        fun tierOf(row: Int): Int = when (row) {
            0 -> 0
            1, 2 -> 1
            else -> 2
        }
    }
}
