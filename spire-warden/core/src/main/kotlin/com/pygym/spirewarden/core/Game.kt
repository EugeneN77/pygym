package com.pygym.spirewarden.core

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

enum class Phase { TITLE, PLAYING, PAUSED, GAME_OVER }

enum class Key { LEFT, RIGHT, FIRE, BACK }

/**
 * Spire Warden: a fixed-screen shooter. A warden on the castle rampart casts bolts at a
 * flock of gargoyles that perch in formation and break off to dive at the rampart.
 *
 * Pure Kotlin: the platform feeds input and calls [update] / [draw] on one thread.
 * The playfield is [W] units wide and [h] units tall (set from the screen's aspect ratio).
 */
class Game(private val host: Host, seed: Long = System.nanoTime()) {

    companion object {
        const val W = 360f
        const val COLS = 10
        const val ROWS = 6
        const val CELL_W = 30f
        const val CELL_H = 23f
        const val FORM_TOP = 92f
        const val FORM_MIN_X = 24f
        const val FORM_MAX_X = W - 24f - CELL_W * (COLS - 1)
        const val FORM_SWAY_SPEED = 14f
        const val INTRO_TIME = 1.6f
        const val CLEAR_TIME = 1.8f
        const val PEEL_TIME = 0.7f
        const val PEEL_RADIUS = 22f
        const val PLAYER_KEY_SPEED = 190f
        const val PLAYER_DRAG_SPEED = 320f
        const val BOLT_SPEED = 560f
        const val RAMPART_H = 56f
        const val START_RESERVES = 2
        const val EXTRA_LIFE_EVERY = 10000
        const val PAUSE_BTN_X = W - 26f
        const val PAUSE_BTN_Y = 34f

        /** Below this playfield height the title screen drops its extras to fit the menu. */
        const val COMPACT_H = 660f
        const val PILL_W = 92f
        const val PILL_H = 26f
        const val PILL_GAP = 102f

        /** Columns occupied in each row, top to bottom: 2, 6, 8, 10, 10, 10 = 46 gargoyles. */
        val ROW_COLS: Array<IntArray> = arrayOf(
            intArrayOf(3, 6),
            (2..7).toList().toIntArray(),
            (1..8).toList().toIntArray(),
            (0..9).toList().toIntArray(),
            (0..9).toList().toIntArray(),
            (0..9).toList().toIntArray(),
        )
        val ROW_KIND = arrayOf(
            EnemyKind.DREAD, EnemyKind.HORNED, EnemyKind.IMP,
            EnemyKind.BAT, EnemyKind.BAT, EnemyKind.BAT,
        )
    }

    private val rng = Random(seed)

    // ---- View ----
    var h = 640f
        private set

    fun setViewHeight(height: Float) {
        h = height
    }

    val rampartTop: Float get() = h - RAMPART_H
    val playerY: Float get() = rampartTop - 14f

    // ---- State ----
    var phase = Phase.TITLE
        private set
    var time = 0f
        private set
    private var phaseT = 0f

    var score = 0
        private set
    var difficulty = host.loadDifficulty()
        private set
    var highScore = host.loadHighScore(difficulty)
        private set
    private var newBest = false
    var muted = host.loadMuted()
        private set
    var wave = 0
        private set
    var reserves = START_RESERVES
        private set
    private var nextExtraLife = EXTRA_LIFE_EVERY

    var playerX = W / 2
        private set
    var playerAlive = true
        private set
    private var playerVx = 0f
    internal var deathsByEmber = 0
    internal var deathsByBody = 0
    private var deadT = 0f
    var invuln = 0f
        private set
    var shield = false
        private set

    // Bolt: at most one in flight.
    var boltActive = false
        private set
    var boltX = 0f
        private set
    var boltY = 0f
        private set
    private var boltCooldown = 0f

    var streak = 0
        private set
    val comboMult: Int get() = min(4, max(1, streak))

    val enemies = ArrayList<Enemy>(46)
    private val grid = Array(ROWS) { arrayOfNulls<Enemy>(COLS) }
    var formX = (FORM_MIN_X + FORM_MAX_X) / 2
        private set
    private var formDir = 1f
    private var introT = INTRO_TIME
    private var clearT = -1f
    private var diveTimer = 2f
    private var snipeTimer = 2f

    val embers = ArrayList<Ember>()
    var rune: Rune? = null
        private set
    private val particles = Array(320) { Particle() }
    private val rings = ArrayList<Ring>()
    private val popups = ArrayList<Popup>()

    // ---- Input ----
    private var keyLeft = false
    private var keyRight = false
    private var keyFire = false
    private var moveId = -1
    private var anchorFinger = 0f
    private var anchorShip = 0f
    private var dragTarget = -1f
    private val touchesDown = HashSet<Int>()

    // =====================================================================
    // Difficulty
    // =====================================================================

    // Wave-1 values come from the selected Difficulty and ramp up each wave.
    private val d: Difficulty get() = difficulty
    private val diveInterval: Float get() = max(d.minInterval, d.diveInterval - d.intervalRamp * (wave - 1))
    private val maxDivers: Int get() = min(d.divers + (wave - 1) / 2, d.diversCap)
    private val diveSpeed: Float get() = min(d.diveSpeed + 10f * (wave - 1), d.diveSpeedCap)
    private val maxSteer: Float get() = min(d.steer + 6f * (wave - 1), d.steerCap)
    private val emberSpeed: Float get() = min(d.emberSpeed + 12f * (wave - 1), d.emberSpeedCap)
    private val shotsMax: Int get() = min(d.shots + (wave - 1) / 2, 5)
    private val snipeInterval: Float get() =
        if (d.snipeInterval <= 0f) 0f else max(0.6f, d.snipeInterval - 0.08f * (wave - 1))

    val aliveCount: Int get() = enemies.count { it.alive }
    private val aggressive: Boolean get() = aliveCount in 1..5

    // =====================================================================
    // Game flow
    // =====================================================================

    fun startGame() {
        score = 0
        newBest = false
        wave = 0
        reserves = START_RESERVES
        nextExtraLife = EXTRA_LIFE_EVERY
        streak = 0
        shield = false
        rune = null
        embers.clear()
        popups.clear()
        rings.clear()
        particles.forEach { it.active = false }
        boltActive = false
        spawnPlayer()
        invuln = 0f
        phase = Phase.PLAYING
        phaseT = 0f
        nextWave()
    }

    private fun spawnPlayer() {
        playerX = W / 2
        playerAlive = true
        deadT = 0f
        invuln = d.respawnGrace
        moveId = -1
        dragTarget = -1f
    }

    private fun nextWave() {
        wave++
        enemies.clear()
        for (r in 0 until ROWS) for (c in 0 until COLS) grid[r][c] = null
        for (r in 0 until ROWS) {
            for (c in ROW_COLS[r]) {
                val e = Enemy(ROW_KIND[r], r, c)
                enemies.add(e)
                grid[r][c] = e
            }
        }
        formX = (FORM_MIN_X + FORM_MAX_X) / 2
        formDir = 1f
        introT = 0f
        clearT = -1f
        diveTimer = 1.2f
        snipeTimer = 2.0f
        embers.clear()
        placePerched()
        sound(Sound.WAVE_START)
    }

    private fun gameOver() {
        phase = Phase.GAME_OVER
        phaseT = 0f
        if (score >= highScore && score > 0) {
            highScore = score
            host.saveHighScore(difficulty, highScore)
        }
    }

    fun pause() {
        if (phase == Phase.PLAYING) {
            phase = Phase.PAUSED
            touchesDown.clear()
            moveId = -1
            keyLeft = false; keyRight = false; keyFire = false
            if (score >= highScore && score > 0) host.saveHighScore(difficulty, score)
        }
    }

    private fun resume() {
        if (phase == Phase.PAUSED) phase = Phase.PLAYING
    }

    /** Abandons the current game (keeping its best score) and returns to the title screen. */
    fun toTitle() {
        if (score >= highScore && score > 0) host.saveHighScore(difficulty, score)
        phase = Phase.TITLE
        phaseT = 0f
        enemies.clear()
        embers.clear()
        rings.clear()
        popups.clear()
        particles.forEach { it.active = false }
        rune = null
        boltActive = false
        touchCancelAll()
        keyLeft = false; keyRight = false; keyFire = false
    }

    /** Chooses the difficulty for the next game. Only on the title screen. */
    fun selectDifficulty(level: Difficulty) {
        if (phase != Phase.TITLE || level == difficulty) return
        difficulty = level
        highScore = host.loadHighScore(level)
        newBest = false
        host.saveDifficulty(level)
        sound(Sound.CAST)
    }

    private fun toggleMute() {
        muted = !muted
        host.saveMuted(muted)
    }

    private fun sound(s: Sound) {
        if (!muted) host.playSound(s)
    }

    // =====================================================================
    // Input (call on the game thread)
    // =====================================================================

    // Title and menu layout, anchored to the rampart so it fits every screen height.
    val soundBtnY: Float get() = if (phase == Phase.PAUSED) h * 0.62f else rampartTop - 18f
    val menuBtnY: Float get() = if (phase == Phase.PAUSED) h * 0.70f else h * 0.76f
    val pillY: Float get() = rampartTop - 98f
    fun pillX(level: Difficulty): Float = W / 2 + (level.ordinal - 1) * PILL_GAP

    private fun hitButton(x: Float, y: Float, cy: Float) = abs(x - W / 2) < 80f && abs(y - cy) < 20f

    private fun hitPill(x: Float, y: Float): Difficulty? =
        if (abs(y - pillY) > 20f) null
        else Difficulty.entries.firstOrNull { abs(x - pillX(it)) < PILL_GAP / 2 }

    fun touchDown(id: Int, x: Float, y: Float) {
        when (phase) {
            Phase.TITLE -> {
                val pill = hitPill(x, y)
                when {
                    pill != null -> selectDifficulty(pill)
                    hitButton(x, y, soundBtnY) -> toggleMute()
                    else -> startGame()
                }
            }
            Phase.PAUSED -> when {
                hitButton(x, y, soundBtnY) -> toggleMute()
                hitButton(x, y, menuBtnY) -> toTitle()
                else -> resume()
            }
            Phase.GAME_OVER -> if (phaseT > 1.2f) {
                if (hitButton(x, y, menuBtnY)) toTitle() else startGame()
            }
            Phase.PLAYING -> {
                if (hypot(x - PAUSE_BTN_X, y - PAUSE_BTN_Y) < 26f) {
                    pause()
                    return
                }
                touchesDown.add(id)
                if (moveId == -1) {
                    moveId = id
                    anchorFinger = x
                    anchorShip = playerX
                    dragTarget = playerX
                }
            }
        }
    }

    fun touchMove(id: Int, x: Float, @Suppress("UNUSED_PARAMETER") y: Float) {
        if (phase == Phase.PLAYING && id == moveId) {
            dragTarget = (anchorShip + (x - anchorFinger) * 1.15f).coerceIn(14f, W - 14f)
        }
    }

    fun touchUp(id: Int) {
        touchesDown.remove(id)
        if (id == moveId) {
            moveId = -1
            dragTarget = -1f
            // Hand movement to another finger still down, if any.
            touchesDown.firstOrNull()?.let { moveId = it; anchorShip = playerX; dragTarget = playerX }
        }
    }

    fun touchCancelAll() {
        touchesDown.clear()
        moveId = -1
        dragTarget = -1f
    }

    fun keyDown(k: Key) {
        when (k) {
            Key.LEFT -> {
                keyLeft = true
                if (phase == Phase.TITLE) selectDifficulty(Difficulty.entries[max(0, difficulty.ordinal - 1)])
            }
            Key.RIGHT -> {
                keyRight = true
                if (phase == Phase.TITLE) {
                    selectDifficulty(Difficulty.entries[min(Difficulty.entries.size - 1, difficulty.ordinal + 1)])
                }
            }
            Key.FIRE -> {
                keyFire = true
                when (phase) {
                    Phase.TITLE -> startGame()
                    Phase.PAUSED -> resume()
                    Phase.GAME_OVER -> if (phaseT > 1.2f) startGame()
                    Phase.PLAYING -> {}
                }
            }
            Key.BACK -> {}
        }
    }

    fun keyUp(k: Key) {
        when (k) {
            Key.LEFT -> keyLeft = false
            Key.RIGHT -> keyRight = false
            Key.FIRE -> keyFire = false
            Key.BACK -> {}
        }
    }

    /**
     * Back button: pauses a running game; from the pause or game-over screen goes to the title.
     * Returns false on the title screen, where the app should close.
     */
    fun back(): Boolean = when (phase) {
        Phase.PLAYING -> { pause(); true }
        Phase.PAUSED, Phase.GAME_OVER -> { toTitle(); true }
        Phase.TITLE -> false
    }

    // =====================================================================
    // Update
    // =====================================================================

    fun update(dt: Float) {
        if (phase == Phase.PAUSED) return
        time += dt
        phaseT += dt
        updateEffects(dt)
        if (phase == Phase.TITLE) {
            swayFormation(dt)
            return
        }
        if (phase == Phase.GAME_OVER) {
            updateFormation(dt)
            updateEnemies(dt)
            updateEmbers(dt)
            return
        }
        updatePlayer(dt)
        updateBolt(dt)
        updateFormation(dt)
        updateDiveLaunch(dt)
        updateSnipers(dt)
        updateEnemies(dt)
        updateEmbers(dt)
        checkBodyCollisions()
        updateRune(dt)
        updateFlow(dt)
    }

    private fun updatePlayer(dt: Float) {
        if (invuln > 0f) invuln -= dt
        if (!playerAlive) { playerVx = 0f; return }
        val prevX = playerX
        var dir = 0f
        if (keyLeft) dir -= 1f
        if (keyRight) dir += 1f
        if (dir != 0f) {
            playerX += dir * PLAYER_KEY_SPEED * dt
            dragTarget = -1f
            if (moveId != -1) {
                anchorShip = playerX
            }
        } else if (dragTarget >= 0f) {
            val d = dragTarget - playerX
            val step = PLAYER_DRAG_SPEED * dt
            playerX += d.coerceIn(-step, step)
        }
        playerX = playerX.coerceIn(14f, W - 14f)
        if (dt > 0f) playerVx += ((playerX - prevX) / dt - playerVx) * min(1f, 8f * dt)

        boltCooldown -= dt
        val firing = keyFire || touchesDown.isNotEmpty()
        if (firing && !boltActive && boltCooldown <= 0f) {
            boltActive = true
            boltX = playerX
            boltY = playerY - 30f
            boltCooldown = 0.12f
            sound(Sound.CAST)
        }
    }

    private fun updateBolt(dt: Float) {
        if (!boltActive) return
        boltY -= BOLT_SPEED * dt
        if (boltY < -10f) {
            boltActive = false
            streak = 0 // a miss breaks the combo
            return
        }
        for (e in enemies) {
            if (!e.alive) continue
            val r = e.kind.radius * e.kind.scale * 0.9f + 3f
            val dx = e.x - boltX
            val dy = e.y - boltY
            if (dx * dx + dy * dy < r * r) {
                boltActive = false
                killEnemy(e, byBolt = true)
                return
            }
        }
    }

    private fun swayFormation(dt: Float) {
        formX += formDir * FORM_SWAY_SPEED * dt
        if (formX > FORM_MAX_X) { formX = FORM_MAX_X; formDir = -1f }
        if (formX < FORM_MIN_X) { formX = FORM_MIN_X; formDir = 1f }
    }

    private fun introOffset(): Float {
        if (introT >= INTRO_TIME) return 0f
        val u = introT / INTRO_TIME
        val ease = 1f - (1f - u) * (1f - u) * (1f - u)
        return -260f * (1f - ease)
    }

    fun slotX(col: Int) = formX + col * CELL_W
    fun slotY(row: Int) = FORM_TOP + row * CELL_H + introOffset()

    private fun placePerched() {
        for (e in enemies) if (e.state == EState.PERCHED) {
            e.x = slotX(e.col)
            e.y = slotY(e.row)
        }
    }

    private fun updateFormation(dt: Float) {
        if (introT < INTRO_TIME) introT += dt
        swayFormation(dt)
        placePerched()
    }

    private fun isPerched(r: Int, c: Int): Boolean =
        r in 0 until ROWS && c in 0 until COLS && grid[r][c]?.state == EState.PERCHED

    private fun updateDiveLaunch(dt: Float) {
        if (!playerAlive || introT < INTRO_TIME || clearT >= 0f) return
        diveTimer -= dt
        if (diveTimer > 0f) return
        val diving = enemies.count { it.diving }
        val limit = if (aggressive) aliveCount else maxDivers
        if (diving < limit) launchDive()
        diveTimer = if (aggressive) 0.3f + rng.nextFloat() * 0.4f else diveInterval * (0.6f + rng.nextFloat() * 0.8f)
    }

    /** Perched gargoyles with a clear line below them drop embers at the warden. */
    private fun updateSnipers(dt: Float) {
        if (snipeInterval <= 0f || !playerAlive || introT < INTRO_TIME || clearT >= 0f) return
        snipeTimer -= dt
        if (snipeTimer > 0f) return
        snipeTimer = snipeInterval * (0.6f + rng.nextFloat() * 0.8f)
        val shooters = enemies.filter { e ->
            e.state == EState.PERCHED && (e.row + 1 until ROWS).none { r -> isPerched(r, e.col) }
        }
        if (shooters.isEmpty()) return
        // Favor the ones closest to the warden's column.
        val e = shooters.sortedBy { abs(it.x - playerX) }.take(3).let { it[rng.nextInt(it.size)] }
        val speed = emberSpeed * 0.8f
        val t = (playerY - e.y) / speed
        val target = playerX + playerVx * t * 0.5f + (rng.nextFloat() - 0.5f) * 40f
        embers.add(Ember(e.x, e.y + 8f, ((target - e.x) / t).coerceIn(-90f, 90f), speed))
        sound(Sound.EMBER)
    }

    /** Sends one gargoyle (or a raid of a Dread and its escorts) down at the rampart. */
    internal fun launchDive() {
        val perched = enemies.filter { it.state == EState.PERCHED }
        if (perched.isEmpty()) return

        val dreads = perched.filter { it.kind == EnemyKind.DREAD }
        if (dreads.isNotEmpty() && rng.nextFloat() < d.raidChance) {
            val d = dreads[rng.nextInt(dreads.size)]
            val escorts = perched
                .filter { it.kind == EnemyKind.HORNED && abs(it.col - d.col) <= 2 }
                .sortedBy { abs(it.col - d.col) }
                .take(2)
                .sortedBy { it.col }
            startDive(d, null, 0f, 0f)
            d.escortsKilledFirst = 0
            when (escorts.size) {
                1 -> startDive(escorts[0], d, if (escorts[0].col < d.col) -18f else 18f, -12f)
                2 -> {
                    startDive(escorts[0], d, -18f, -12f)
                    startDive(escorts[1], d, 18f, -12f)
                }
            }
            sound(Sound.DIVE)
            return
        }

        val exposed = perched.filter { !isPerched(it.row, it.col - 1) || !isPerched(it.row, it.col + 1) }
        val pool = exposed.ifEmpty { perched }
        startDive(pool[rng.nextInt(pool.size)], null, 0f, 0f)
        sound(Sound.DIVE)
    }

    private fun startDive(e: Enemy, leader: Enemy?, offX: Float, offY: Float) {
        e.state = EState.PEEL
        e.t = 0f
        e.ox = e.x
        e.oy = e.y
        e.peelDir = leader?.peelDir ?: if (e.col < COLS / 2) -1 else 1
        e.leader = leader
        e.offX = offX
        e.offY = offY
        e.shotsLeft = shotCount()
        e.nextShotY = 0f
        e.wobblePhase = rng.nextFloat() * 6.28f
        e.vx = 0f
        e.vy = 0f
    }

    private fun headingAngle(vx: Float, vy: Float): Float =
        (atan2(vy.toDouble(), vx.toDouble()) * 180.0 / PI).toFloat() - 90f

    private fun approachAngle(cur: Float, target: Float, k: Float): Float {
        var d = (target - cur) % 360f
        if (d > 180f) d -= 360f
        if (d < -180f) d += 360f
        return cur + d * k
    }

    private fun updateEnemies(dt: Float) {
        for (e in enemies) {
            if (!e.alive) continue
            e.t += dt
            when (e.state) {
                EState.PERCHED -> e.angle = approachAngle(e.angle, 0f, min(1f, 8f * dt))
                EState.PEEL, EState.DIVE -> {
                    val lead = e.leader
                    if (lead != null) {
                        if (lead.alive && (lead.state == EState.PEEL || lead.state == EState.DIVE)) {
                            e.state = lead.state
                            e.x = lead.x + e.offX
                            e.y = lead.y + e.offY
                            e.vx = lead.vx
                            e.vy = lead.vy
                            e.angle = lead.angle
                            if (e.state == EState.DIVE) {
                                if (e.nextShotY == 0f) e.nextShotY = e.y + 30f + rng.nextFloat() * 60f
                                tryFire(e)
                            }
                            continue
                        }
                        // Leader gone: fly on alone.
                        e.leader = null
                        if (e.state == EState.PEEL) beginDive(e)
                    }
                    if (e.state == EState.PEEL) updatePeel(e, dt) else updateDive(e, dt)
                }
                EState.RETURN -> updateReturn(e, dt)
                EState.DEAD -> {}
            }
        }
    }

    private fun updatePeel(e: Enemy, dt: Float) {
        val u = min(1f, e.t / PEEL_TIME)
        val th = PI + u * 1.3 * PI
        val nx = e.ox + e.peelDir * (PEEL_RADIUS + PEEL_RADIUS * cos(th).toFloat())
        val ny = e.oy + PEEL_RADIUS * sin(th).toFloat()
        if (dt > 0f) {
            e.vx = (nx - e.x) / dt
            e.vy = (ny - e.y) / dt
        }
        e.x = nx
        e.y = ny
        e.angle = approachAngle(e.angle, headingAngle(e.vx, e.vy), min(1f, 14f * dt))
        if (u >= 1f) beginDive(e)
    }

    private fun beginDive(e: Enemy) {
        e.state = EState.DIVE
        e.t = 0f
        e.nextShotY = e.y + 30f + rng.nextFloat() * 60f
    }

    private fun shotCount() = d.minShots + rng.nextInt(max(1, shotsMax - d.minShots + 1))

    private fun tryFire(e: Enemy) {
        if (e.shotsLeft > 0 && e.y >= e.nextShotY && e.y > 0f && e.y < playerY - 70f && playerAlive) {
            e.shotsLeft--
            e.nextShotY = e.y + 28f + rng.nextFloat() * 30f
            // Aim where the warden will be, leading a moving target.
            val t = (playerY - e.y) / emberSpeed
            val target = playerX + playerVx * t * d.aimLead + (rng.nextFloat() - 0.5f) * 24f
            val vx = ((target - e.x) / t * d.aimAccuracy).coerceIn(-d.aimClamp, d.aimClamp)
            embers.add(Ember(e.x, e.y + 8f, vx, emberSpeed))
            if (e.kind == EnemyKind.DREAD && d.raidSpread) {
                // Raid leaders fire a three-way spread.
                embers.add(Ember(e.x, e.y + 8f, vx - 60f, emberSpeed * 0.95f))
                embers.add(Ember(e.x, e.y + 8f, vx + 60f, emberSpeed * 0.95f))
            }
            sound(Sound.EMBER)
        }
    }

    private fun updateDive(e: Enemy, dt: Float) {
        if (playerAlive && e.y < playerY - d.steerCutoff) {
            val desired = ((playerX - e.x) * 1.6f).coerceIn(-maxSteer, maxSteer)
            e.vx += (desired - e.vx) * min(1f, 2.2f * dt)
        }
        e.vx += sin(e.t * 5f + e.wobblePhase) * 40f * dt
        e.vy += (diveSpeed - e.vy) * min(1f, 2.5f * dt)
        e.x += e.vx * dt
        e.y += e.vy * dt
        if (e.x < 12f) { e.x = 12f; e.vx = abs(e.vx) }
        if (e.x > W - 12f) { e.x = W - 12f; e.vx = -abs(e.vx) }
        e.angle = approachAngle(e.angle, headingAngle(e.vx, e.vy), min(1f, 10f * dt))
        tryFire(e)

        if (e.y > h + 24f) {
            e.y = -24f
            e.leader = null
            if (aggressive && playerAlive && clearT < 0f) {
                // The last few gargoyles keep attacking instead of returning to roost.
                e.x = 40f + rng.nextFloat() * (W - 80f)
                e.vx = 0f
                e.shotsLeft = shotCount()
                e.nextShotY = 40f + rng.nextFloat() * 60f
                e.t = 0f
            } else {
                e.state = EState.RETURN
                e.t = 0f
            }
        }
    }

    private fun updateReturn(e: Enemy, dt: Float) {
        val sx = slotX(e.col)
        val sy = slotY(e.row)
        val dx = sx - e.x
        val dy = sy - e.y
        val d = hypot(dx, dy)
        val sp = 160f
        if (d <= sp * dt + 0.5f) {
            e.state = EState.PERCHED
            e.x = sx
            e.y = sy
            e.vx = 0f
            e.vy = 0f
            e.t = 0f
        } else {
            e.vx = dx / d * sp
            e.vy = dy / d * sp
            e.x += e.vx * dt
            e.y += e.vy * dt
            e.angle = approachAngle(e.angle, if (d < 40f) 0f else headingAngle(e.vx, e.vy), min(1f, 8f * dt))
        }
    }

    private fun updateEmbers(dt: Float) {
        val it = embers.iterator()
        while (it.hasNext()) {
            val b = it.next()
            b.x += b.vx * dt
            b.y += b.vy * dt
            if (b.y > h + 10f || b.x < -10f || b.x > W + 10f) {
                it.remove()
                continue
            }
            if (phase == Phase.PLAYING && playerAlive &&
                abs(b.x - playerX) < 8f && b.y > playerY - 16f && b.y < playerY + 14f
            ) {
                it.remove()
                hitPlayer(null)
            }
        }
    }

    private fun checkBodyCollisions() {
        if (!playerAlive) return
        for (e in enemies) {
            if (!e.diving) continue
            val r = e.kind.radius * e.kind.scale * 0.8f + 9f
            val dx = e.x - playerX
            val dy = e.y - (playerY - 4f)
            if (dx * dx + dy * dy < r * r) {
                hitPlayer(e)
                if (!playerAlive) return
            }
        }
    }

    private fun hitPlayer(by: Enemy?) {
        if (invuln > 0f || !playerAlive) return
        if (shield) {
            shield = false
            invuln = 1.2f
            ring(playerX, playerY - 6f, 34f, 0.4f, 0xFF7CF5C4.toInt())
            sound(Sound.SHIELD_BREAK)
            if (by != null) killEnemy(by, byBolt = false)
            return
        }
        playerAlive = false
        if (by == null) deathsByEmber++ else deathsByBody++
        deadT = 0f
        streak = 0
        boltActive = false
        if (by != null) killEnemy(by, byBolt = false)
        burst(playerX, playerY - 6f, 40, intArrayOf(0xFF8E6BFF.toInt(), 0xFF6FF3FF.toInt(), 0xFFFFFFFF.toInt(), 0xFFFFD25A.toInt()), 160f, 1.0f)
        ring(playerX, playerY - 6f, 60f, 0.7f, 0xFFB79CFF.toInt())
        sound(Sound.PLAYER_DOWN)
        host.haptic()
    }

    internal fun killEnemy(e: Enemy, byBolt: Boolean) {
        val wasDiving = e.diving
        val lead = e.leader
        if (lead != null && lead.alive && (lead.state == EState.PEEL || lead.state == EState.DIVE)) {
            lead.escortsKilledFirst++
        }
        e.state = EState.DEAD
        grid[e.row][e.col] = null
        burst(e.x, e.y, 16, Art.debrisColors(e.kind), 110f, 0.55f)
        ring(e.x, e.y, 18f * e.kind.scale, 0.3f, 0xFFFFE9A8.toInt())
        sound(Sound.HIT)

        val pts: Int
        if (wasDiving) {
            val base = if (e.kind == EnemyKind.DREAD) {
                when (e.escortsKilledFirst) { 0 -> 150; 1 -> 300; else -> 600 }
            } else e.kind.divePts
            if (byBolt) {
                streak++
                pts = base * comboMult
            } else pts = base
            popups.add(Popup(e.x, e.y, if (byBolt && comboMult > 1) "$pts x$comboMult" else "$pts", 0.9f,
                if (base >= 300) 0xFFFFD25A.toInt() else 0xFFFFFFFF.toInt()))
            if (rune == null && !shield && rng.nextFloat() < (if (e.kind == EnemyKind.DREAD) 0.35f else 0.10f)) {
                rune = Rune(e.x, e.y)
            }
        } else {
            pts = e.kind.perchPts
        }
        addScore(pts)
    }

    private fun addScore(pts: Int) {
        score += pts
        if (score > highScore) {
            highScore = score
            newBest = true
        }
        if (score >= nextExtraLife) {
            nextExtraLife += EXTRA_LIFE_EVERY
            reserves++
            popups.add(Popup(W / 2, h * 0.5f, "EXTRA WARDEN!", 1.4f, 0xFF7CF5C4.toInt()))
            sound(Sound.EXTRA_LIFE)
        }
    }

    private fun updateRune(dt: Float) {
        val r = rune ?: return
        r.t += dt
        r.y += 80f * dt
        r.x += sin(r.t * 3f) * 20f * dt
        if (playerAlive && hypot(r.x - playerX, r.y - (playerY - 4f)) < 20f) {
            rune = null
            shield = true
            ring(playerX, playerY - 6f, 30f, 0.4f, 0xFF7CF5C4.toInt())
            popups.add(Popup(playerX, playerY - 30f, "SHIELD", 1.0f, 0xFF7CF5C4.toInt()))
            sound(Sound.RUNE)
        } else if (r.y > h + 10f) {
            rune = null
        }
    }

    private fun updateFlow(dt: Float) {
        if (!playerAlive) {
            deadT += dt
            if (reserves <= 0) {
                if (deadT > 1.4f) gameOver()
            } else if (deadT > 2.0f && enemies.none { it.diving } && embers.isEmpty()) {
                reserves--
                spawnPlayer()
            }
        }
        if (clearT < 0f && enemies.none { it.alive }) {
            clearT = 0f
            embers.clear()
        }
        if (clearT >= 0f) {
            clearT += dt
            if (clearT >= CLEAR_TIME && (playerAlive || reserves > 0)) nextWave()
        }
    }

    // ---- Effects ----

    private fun burst(x: Float, y: Float, n: Int, colors: IntArray, speed: Float, life: Float) {
        var spawned = 0
        for (p in particles) {
            if (p.active) continue
            val a = rng.nextFloat() * 6.2832f
            val s = speed * (0.3f + rng.nextFloat() * 0.7f)
            p.active = true
            p.x = x
            p.y = y
            p.vx = cos(a) * s
            p.vy = sin(a) * s
            p.maxLife = life * (0.6f + rng.nextFloat() * 0.6f)
            p.life = p.maxLife
            p.size = 1.5f + rng.nextFloat() * 2.2f
            p.color = colors[rng.nextInt(colors.size)]
            if (++spawned >= n) break
        }
    }

    private fun ring(x: Float, y: Float, r: Float, life: Float, color: Int) {
        rings.add(Ring(x, y, r, life, life, color))
    }

    private fun updateEffects(dt: Float) {
        for (p in particles) {
            if (!p.active) continue
            p.life -= dt
            if (p.life <= 0f) { p.active = false; continue }
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.vy += 120f * dt
            p.vx *= 1f - 1.5f * dt
        }
        rings.removeAll { it.life -= dt; it.life <= 0f }
        popups.removeAll { it.life -= dt; it.y -= 30f * dt; it.life <= 0f }
    }

    // =====================================================================
    // Draw
    // =====================================================================

    fun draw(g: Gfx) {
        // On short screens the title menu needs the space where the moon sits.
        Art.background(g, W, h, time, moon = phase != Phase.TITLE || h >= COMPACT_H)
        Art.rampart(g, W, h, rampartTop)

        if (phase != Phase.TITLE) {
            for (e in enemies) if (e.state == EState.PERCHED) drawEnemy(g, e)
            for (e in enemies) if (e.diving) drawEnemy(g, e)
            for (b in embers) Art.ember(g, b.x, b.y, time)
            if (boltActive) Art.bolt(g, boltX, boltY, time)
            rune?.let { Art.rune(g, it.x, it.y, it.t) }
            if (playerAlive && (invuln <= 0f || ((time * 10f).toInt() % 2 == 0))) {
                Art.warden(g, playerX, playerY, time, !boltActive)
                if (shield) Art.shield(g, playerX, playerY - 6f, time)
            }
        }

        for (p in particles) {
            if (!p.active) continue
            g.fillCircle(p.x, p.y, p.size * (0.4f + 0.6f * p.life / p.maxLife), withAlpha(p.color, p.life / p.maxLife))
        }
        for (r in rings) {
            val u = 1f - r.life / r.maxLife
            g.strokeCircle(r.x, r.y, r.maxR * (0.3f + 0.7f * u), 2.5f * (1f - u) + 0.5f, withAlpha(r.color, 1f - u))
        }
        for (p in popups) {
            g.text(p.text, p.x, p.y, 11f, withAlpha(p.color, min(1f, p.life * 2f)), Align.CENTER)
        }

        drawHud(g)

        when (phase) {
            Phase.TITLE -> drawTitle(g)
            Phase.PAUSED -> drawPaused(g)
            Phase.GAME_OVER -> drawGameOver(g)
            Phase.PLAYING -> {
                if (introT < INTRO_TIME) {
                    g.text("WAVE $wave", W / 2, h * 0.47f, 24f, 0xFFFFD25A.toInt(), Align.CENTER)
                    if (wave == 1) g.text("DRAG TO MOVE  \u00B7  HOLD TO CAST", W / 2, h * 0.53f, 11f, 0xFFE6DDF5.toInt(), Align.CENTER)
                } else if (clearT >= 0f) {
                    g.text("WAVE $wave CLEARED", W / 2, h * 0.47f, 20f, 0xFF7CF5C4.toInt(), Align.CENTER)
                }
            }
        }
    }

    private fun drawEnemy(g: Gfx, e: Enemy) {
        val flapSpeed = if (e.diving) 14f else 6f
        val flap = 0.5f + 0.5f * sin(time * flapSpeed + e.flapPhase)
        Art.gargoyle(g, e.kind, e.x, e.y, e.angle, flap, time + e.flapPhase)
    }

    private fun pad(n: Int) = n.toString().padStart(6, '0')

    private fun drawHud(g: Gfx) {
        val label = 0xFF7CF5C4.toInt()
        val value = 0xFFFFFFFF.toInt()
        g.text("SCORE", W * 0.22f, 24f, 11f, label, Align.CENTER)
        g.text(pad(score), W * 0.22f, 44f, 16f, value, Align.CENTER)
        g.text("BEST", W * 0.56f, 24f, 11f, label, Align.CENTER)
        g.text(pad(highScore), W * 0.56f, 44f, 16f, value, Align.CENTER)
        if (phase == Phase.PLAYING || phase == Phase.PAUSED) {
            if (streak >= 2) {
                g.text("COMBO x$comboMult", W * 0.22f, 60f, 10f, 0xFFFFD25A.toInt(), Align.CENTER)
            }
            Art.pauseButton(g, PAUSE_BTN_X, PAUSE_BTN_Y)
        }
        if (phase != Phase.TITLE) {
            val y = h - 22f
            for (i in 0 until min(reserves, 8)) Art.hatIcon(g, 16f + i * 18f, y)
            val big = wave / 5
            val small = wave % 5
            var x = W - 14f
            repeat(small) { Art.pennant(g, x, y, false); x -= 11f }
            repeat(min(big, 8)) { Art.pennant(g, x, y, true); x -= 14f }
        }
    }

    private fun blink(rate: Float = 2f) = ((time * rate).toInt() % 2) == 0

    private fun drawButton(g: Gfx, label: String, cy: Float) {
        Art.pill(g, W / 2, cy - 4f, 150f, 26f, 0xFF2E2150.toInt())
        g.text(label, W / 2, cy, 12f, 0xFFE6DDF5.toInt(), Align.CENTER)
    }

    private fun drawSoundButton(g: Gfx) = drawButton(g, if (muted) "SOUND: OFF" else "SOUND: ON", soundBtnY)

    private fun drawDifficultyPills(g: Gfx) {
        g.text("DIFFICULTY", W / 2, pillY - 22f, 10f, 0xFF7CF5C4.toInt(), Align.CENTER)
        for (level in Difficulty.entries) {
            val selected = level == difficulty
            val cx = pillX(level)
            Art.pill(g, cx, pillY, PILL_W, PILL_H, if (selected) 0xFFFFD25A.toInt() else 0xFF2E2150.toInt())
            g.text(level.label, cx, pillY + 4.5f, 12f,
                if (selected) 0xFF2A1640.toInt() else 0xFFB9AEE0.toInt(), Align.CENTER)
        }
    }

    private fun drawTitle(g: Gfx) {
        val gold = 0xFFFFD25A.toInt()
        val shadow = 0xFF3A1F00.toInt()
        val ty = h * 0.17f
        g.text("SPIRE", W / 2 + 2f, ty + 2f, 46f, shadow, Align.CENTER)
        g.text("SPIRE", W / 2, ty, 46f, gold, Align.CENTER)
        g.text("WARDEN", W / 2 + 2f, ty + 46f, 46f, shadow, Align.CENTER)
        g.text("WARDEN", W / 2, ty + 44f, 46f, gold, Align.CENTER)
        g.text("THE GARGOYLE FLOCK DESCENDS", W / 2, ty + 68f, 10f, 0xFFE6DDF5.toInt(), Align.CENTER)

        val top = max(ty + 102f, h * 0.40f)
        val c1 = W * 0.27f
        val c2 = W * 0.53f
        val c3 = W * 0.78f
        g.text("PERCHED", c2, top, 10f, 0xFF7CF5C4.toInt(), Align.CENTER)
        g.text("DIVING", c3, top, 10f, 0xFF7CF5C4.toInt(), Align.CENTER)
        val rows = arrayOf(
            Triple(EnemyKind.DREAD, "60", "150-600"),
            Triple(EnemyKind.HORNED, "50", "100"),
            Triple(EnemyKind.IMP, "40", "80"),
            Triple(EnemyKind.BAT, "30", "60"),
        )
        rows.forEachIndexed { i, (k, p, dv) ->
            val y = top + 28f + i * 30f
            Art.gargoyle(g, k, c1, y - 4f, 0f, 0.5f + 0.5f * sin(time * 6f + i), time + i)
            g.text(p, c2, y, 13f, 0xFFFFFFFF.toInt(), Align.CENTER)
            g.text(dv, c3, y, 13f, 0xFFFFFFFF.toInt(), Align.CENTER)
        }
        if (h >= COMPACT_H) {
            g.text("CHAIN DIVE KILLS x4 \u00B7 RUNES GRANT SHIELDS", W / 2, top + 144f, 10f, 0xFFE6DDF5.toInt(), Align.CENTER)
        }

        drawDifficultyPills(g)
        if (blink()) g.text("TAP TO START", W / 2, rampartTop - 52f, 18f, 0xFFFFFFFF.toInt(), Align.CENTER)
        drawSoundButton(g)
    }

    private fun drawPaused(g: Gfx) {
        g.fillRect(0f, 0f, W, h, 0x99000000.toInt())
        g.text("PAUSED", W / 2, h * 0.45f, 30f, 0xFFFFD25A.toInt(), Align.CENTER)
        g.text("TAP TO RESUME", W / 2, h * 0.52f, 13f, 0xFFFFFFFF.toInt(), Align.CENTER)
        drawSoundButton(g)
        drawButton(g, "MAIN MENU", menuBtnY)
    }

    private fun drawGameOver(g: Gfx) {
        g.fillRect(0f, 0f, W, h, 0x66000000)
        g.text("GAME OVER", W / 2, h * 0.43f, 32f, 0xFFFF6B6B.toInt(), Align.CENTER)
        g.text("SCORE ${pad(score)}", W / 2, h * 0.49f, 15f, 0xFFFFFFFF.toInt(), Align.CENTER)
        g.text("${difficulty.label} \u00B7 REACHED WAVE $wave", W / 2, h * 0.53f, 11f, 0xFFE6DDF5.toInt(), Align.CENTER)
        if (newBest && blink(3f)) g.text("NEW BEST!", W / 2, h * 0.58f, 16f, 0xFFFFD25A.toInt(), Align.CENTER)
        if (phaseT > 1.2f) {
            if (blink()) g.text("TAP TO PLAY AGAIN", W / 2, h * 0.66f, 15f, 0xFFFFFFFF.toInt(), Align.CENTER)
            drawButton(g, "MAIN MENU", menuBtnY)
        }
    }
}
