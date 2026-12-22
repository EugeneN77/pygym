package bridgehold.render

import bridgehold.rules.Battle
import bridgehold.rules.Boss
import bridgehold.rules.Bridge
import bridgehold.rules.Bullets
import bridgehold.rules.CardKind
import bridgehold.rules.Gate
import bridgehold.rules.SideLanes
import bridgehold.rules.ZombieKind
import com.badlogic.gdx.Gdx
import com.badlogic.gdx.graphics.Color
import com.badlogic.gdx.graphics.GL20
import com.badlogic.gdx.graphics.Mesh
import com.badlogic.gdx.graphics.Texture
import com.badlogic.gdx.graphics.VertexAttribute
import com.badlogic.gdx.graphics.VertexAttributes.Usage
import com.badlogic.gdx.graphics.g2d.BitmapFont
import com.badlogic.gdx.graphics.glutils.ShaderProgram
import com.badlogic.gdx.math.MathUtils
import com.badlogic.gdx.math.Vector3
import com.badlogic.gdx.utils.Disposable
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.min

/** Draws a [Battle]. Only ever reads it. */
class WorldRenderer(numbers: BitmapFont) : Disposable {
    val camera = BridgeCamera()
    val effects = Effects()

    /** 0 draws everything. Up to 3 draws less on slower phones, never changing the rules. */
    var detail = 0

    private val solid = Shaders.solid()
    private val deckShader = Shaders.deck()
    private val waterShader = Shaders.water()
    private val gateShader = Shaders.gate()
    private val text = WorldText(numbers)
    private val glow = Glow()

    private val soldiers = InstancedModel(Models.soldier(), SquadView.MOST)
    private val zombies = InstancedModel(Models.zombie(), 500)
    private val farZombies = InstancedModel(Models.farZombie(), 1400)
    private val zombieShadows = InstancedModel(Models.farZombie(), 1400)
    private val armour = InstancedModel(Models.armour(), 700)
    private val boss = InstancedModel(Models.boss(), 1)
    private val mech = InstancedModel(Models.mech(), 1)
    private val ice = InstancedModel(Models.ice(), 1)
    private val cards = InstancedModel(Models.card(), 80)
    private val posts = InstancedModel(Models.gatePost(), 6)
    private val railings = InstancedModel(Models.railings(), 1)
    private val props = Theme.entries.associateWith {
        InstancedModel(
            when (it) {
                Theme.HARBOUR -> Models.buoy()
                Theme.DESERT -> Models.cactus()
                Theme.FROZEN -> Models.iceberg()
            },
            40,
        )
    }
    private val figures = listOf(soldiers, zombies, farZombies, armour, boss, mech, cards, posts, railings) + props.values
    private val shadowed = listOf(soldiers, zombieShadows, boss, mech, cards, posts)

    private val deck = deckMesh()
    private val water = Mesh(true, 4, 6, VertexAttribute(Usage.Position, 3, "a_position"))
    private val gates = List(Bridge.GATE_DEPTHS.size) { gateMesh(it) }
    private val gateLit = FloatArray(gates.size)

    private val slabs = texture("deck.png")
    private val waves = texture("waves.png")
    private val squadView = SquadView()
    private var time = 0f
    private var battleShown: Battle? = null

    /** The front of the squad, which the soldier count floats above. */
    val squadFront: Float get() = squadView.front
    private val tint = Color()
    private val eyeOnScreen = Vector3()

    init {
        water.setVertices(floatArrayOf(-90f, -3f, 40f, 90f, -3f, 40f, 90f, -3f, -140f, -90f, -3f, -140f))
        water.setIndices(shortArrayOf(0, 1, 2, 0, 2, 3))
    }

    private fun texture(file: String) = Texture(Gdx.files.internal(file), true).apply {
        setFilter(Texture.TextureFilter.MipMapLinearLinear, Texture.TextureFilter.Linear)
        setWrap(Texture.TextureWrap.Repeat, Texture.TextureWrap.Repeat)
    }

    /** [clear] is how many pixels at the top are covered by the bar. */
    fun resize(width: Int, height: Int, clear: Float) = camera.fit(width, height, clear)

    /** Where a point in the world appears on the screen, in pixels from the bottom left. */
    fun onScreen(x: Float, y: Float, depth: Float): Vector3 =
        camera.view.project(eyeOnScreen.set(x, y, -depth), 0f, 0f, camera.view.viewportWidth, camera.view.viewportHeight)

    /** [ahead] is how long ago the battle's latest step was, so that fast bullets move evenly at any frame rate. */
    fun render(battle: Battle, theme: Theme, seconds: Float, ahead: Float = 0f) {
        if (battle !== battleShown) {
            battleShown = battle
            squadView.reset()
            effects.clear()
            for (i in battle.gates.indices) gateLit[i] = if (battle.gates[i].lit) 1f else 0f
        }
        time += seconds
        squadView.update(battle.squad, seconds)
        camera.follow(
            Bridge.worldX(battle.squad.u, 0f), seconds,
            effects.shake * MathUtils.sin(time * 71f), effects.shake * MathUtils.sin(time * 83f + 1f),
        )

        for (model in figures) model.clear()
        zombieShadows.clear()
        ice.clear()
        placeScenery(battle, theme)
        placeSquad()
        placeHorde(battle)
        placeGhosts()
        placeBoss(battle, theme)
        placeSideLanes(battle)
        for (model in figures) model.upload()
        zombieShadows.upload()
        ice.upload()

        val gl = Gdx.gl
        gl.glClearColor(theme.fog.r, theme.fog.g, theme.fog.b, 1f)
        gl.glClear(GL20.GL_COLOR_BUFFER_BIT or GL20.GL_DEPTH_BUFFER_BIT or GL20.GL_STENCIL_BUFFER_BIT)
        gl.glEnable(GL20.GL_DEPTH_TEST)
        gl.glEnable(GL20.GL_CULL_FACE)
        drawGround(theme)
        drawShadows(gl, theme)
        bindSolid(theme, shadow = false)
        for (model in figures) model.draw(solid)
        writeCards(battle)
        text.draw(gl, camera.view)
        drawIce(gl, battle, theme)
        for (i in battle.gates.indices.reversed()) drawGate(gl, battle.gates[i], i, seconds)
        placeBullets(battle, ahead)
        placeBits()
        glow.draw(gl, camera.view)
        writePops(gl)
        gl.glDisable(GL20.GL_DEPTH_TEST)
        gl.glDisable(GL20.GL_CULL_FACE)
    }

    // ------------------------------------------------------------ placing things

    private fun placeScenery(battle: Battle, theme: Theme) {
        railings.add(0f, 0f, tint = theme.rail)
        for (i in battle.gates.indices) {
            val depth = battle.gates[i].depth
            for (side in SIDES) posts.add(side * Bridge.halfWidth(depth), curvedZ(1f, depth), size = GATE_HEIGHTS[i] + 0.3f)
        }
        val prop = props.getValue(theme)
        for (i in 0 until 16) {
            val side = SIDES[i % 2]
            val depth = i * 5.3f - 6f
            val away = 3.5f + 3.2f * MathUtils.sin(i * 2.4f) * MathUtils.sin(i * 2.4f)
            val bob = if (theme == Theme.DESERT) 0f else 0.15f * MathUtils.sin(time * 1.3f + i)
            prop.add(
                side * (Bridge.halfWidth(depth) + Models.RAIL_GAP + away), -depth,
                turn = i * 1.7f, size = 1.3f + 0.4f * MathUtils.sin(i * 5.1f), height = -2.9f + bob, lean = bob * 0.4f,
            )
        }
    }

    private fun placeSquad() {
        val recoil = (1f - effects.sinceVolley * 9f).coerceIn(0f, 1f) * 0.07f
        for (i in 0 until squadView.shown) {
            soldiers.add(squadView.x[i], squadView.z[i] + recoil, phase = time * 9f + i * 1.3f, turn = 0f)
        }
    }

    private fun placeHorde(battle: Battle) {
        val horde = battle.horde
        for (i in 0 until horde.size) {
            val depth = horde.depth[i]
            val id = horde.id[i]
            if (!isDrawn(id, depth, detail)) continue
            val u = horde.u[i]
            val kind = horde.kind[i]
            val x = Bridge.worldX(u, depth)
            val z = curvedZ(u, depth)
            val odd = (id * 7919 % 100) / 100f
            val runner = kind == ZombieKind.RUNNER
            val size = if (runner) 0.94f else 0.98f + 0.16f * odd
            val turn = -u * 0.18f + (odd - 0.5f) * 0.4f
            val phase = time * (if (runner) 14f else 6.5f) + id * 1.7f
            val lean = if (runner) 0.32f else 0.08f + 0.06f * odd
            val colour = if (runner) RUNNER else WAVES[horde.wave[i] % WAVES.size]
            tint.set(colour).mul(0.82f + 0.36f * odd)
            val near = depth < 24f && zombies.count < 500
            (if (near) zombies else farZombies).add(x, z, turn, size, phase, horde.hurt[i] * 0.8f, 0f, lean, tint)
            if (kind == ZombieKind.ARMOURED) armour.add(x, z, turn, size, phase, horde.hurt[i] * 0.8f, 0f, lean)
            if (detail == 0 || depth < 22f) zombieShadows.add(x, z, turn, size, phase, lean = lean)
        }
    }

    private fun placeGhosts() {
        val ghosts = effects.ghosts
        for (i in 0 until ghosts.size) {
            val along = ghosts.age[i] / Ghosts.SECONDS
            farZombies.add(
                ghosts.x[i], ghosts.z[i], ghosts.turn[i], size = 1.12f * (1f - along * along), flash = 1f,
                height = 2.6f * along * (1f - 0.5f * along), lean = -0.9f * along,
            )
        }
    }

    private fun placeBits() {
        val bits = effects.bits
        for (i in 0 until bits.size) {
            val life = bits.life[i]
            glow.add(
                bits.x[i], bits.y[i], bits.z[i], bits.width[i], bits.width[i], bits.colour[i], min(1f, life * 2f) * (if (bits.cover[i] in 0.1f..0.7f) 0.6f else 1f),
                cover = if (bits.cover[i] > 0f) 1f else 0f, hard = if (bits.cover[i] > 0.7f) 1f else 0f,
            )
        }
    }

    private fun placeBoss(battle: Battle, theme: Theme) {
        val giant = battle.boss ?: return
        if (!giant.alive) return
        val strike = if (giant.swinging) {
            val left = giant.untilSwing / Boss.SWING_SECONDS
            // Leans back, then slams down as the swing lands.
            if (left < 0.35f) MathUtils.lerp(0.5f, -0.35f, left / 0.35f) else 0f
        } else 0f
        boss.add(
            Bridge.worldX(giant.u, giant.depth), curvedZ(giant.u, giant.depth), size = 1.05f,
            phase = if (giant.swinging) 0.001f else time * 4.2f, flash = giant.hurt * 0.25f, lean = strike, tint = theme.bossTint,
        )
    }

    private fun placeSideLanes(battle: Battle) {
        val lanes = battle.lanes
        for (card in lanes.cards) {
            tint.set(
                when (card.kind) {
                    CardKind.PLUS -> PLUS_CARD
                    CardKind.MINUS -> MINUS_CARD
                    CardKind.BONUS -> BONUS_CARD
                },
            )
            cards.add(Bridge.worldX(card.laneU, card.depth), curvedZ(1f, card.depth), tint = tint)
        }
        val iceX = Bridge.worldX(SideLanes.CENTRE, SideLanes.ICE_DEPTH)
        val iceZ = curvedZ(1f, SideLanes.ICE_DEPTH)
        lanes.ice?.let {
            val x = Bridge.worldX(SideLanes.CENTRE, it.depth)
            val z = curvedZ(1f, it.depth)
            mech.add(x, z, turn = PI.toFloat(), size = 0.76f)
            ice.add(x, z, opacity = 0.55f)
        }
        if (lanes.mechSeconds > 0f) {
            // Jumps from the broken ice to its place beside the squad, and leaves the same way.
            val since = SideLanes.MECH_SECONDS - lanes.mechSeconds
            val jump = MathUtils.clamp(since / 0.7f, 0f, 1f)
            val leaving = MathUtils.clamp(1f - lanes.mechSeconds / 0.6f, 0f, 1f)
            val standX = Bridge.worldX(Battle.MECH_U, 1.5f)
            mech.add(
                MathUtils.lerp(iceX, standX, jump), MathUtils.lerp(iceZ, -1.5f, jump),
                turn = PI.toFloat() * (1f - jump), size = 0.8f, phase = if (jump < 1f) 0f else time * 5f,
                height = 3f * jump * (1f - jump) + 14f * leaving * leaving,
            )
        }
    }

    private fun placeBullets(battle: Battle, ahead: Float) {
        val bullets = battle.bullets
        for (i in 0 until bullets.size) {
            val depth = bullets.depth[i] + ahead * Bullets.SPEED
            val u = bullets.u[i]
            val boost = min(bullets.boosts[i], BULLETS.lastIndex)
            // Along a lane that spreads with distance, "straight ahead" leans outwards.
            val lean = if (abs(u) < 1f) u * 0.165f else 0.165f * MathUtils.clamp(u, -1f, 1f)
            glow.add(
                Bridge.worldX(u, depth), 0.65f, curvedZ(u, depth), 2.1f + 0.3f * boost, 0.3f + 0.07f * boost, BULLETS[boost], 1.1f,
                turn = -lean, flat = true,
            )
        }
    }

    // ------------------------------------------------------------ drawing

    private fun bindSolid(theme: Theme, shadow: Boolean) {
        solid.bind()
        solid.setUniformMatrix("u_view", camera.view.combined)
        solid.setUniformf("u_light", theme.light)
        solid.setUniformf("u_sun", theme.sun.r, theme.sun.g, theme.sun.b)
        solid.setUniformf("u_sky", theme.sky.r, theme.sky.g, theme.sky.b)
        solid.setUniformf("u_ground", theme.ground.r, theme.ground.g, theme.ground.b)
        solid.setUniformf("u_shadow", if (shadow) 1f else 0f)
        fog(solid, theme)
    }

    private fun fog(shader: ShaderProgram, theme: Theme) {
        shader.setUniformf("u_fog", theme.fog.r, theme.fog.g, theme.fog.b)
        shader.setUniformf("u_eye", camera.view.position)
    }

    private fun drawGround(theme: Theme) {
        waves.bind(0)
        waterShader.bind()
        waterShader.setUniformi("u_texture", 0)
        waterShader.setUniformMatrix("u_view", camera.view.combined)
        waterShader.setUniformf("u_deep", theme.deep.r, theme.deep.g, theme.deep.b)
        waterShader.setUniformf("u_shallow", theme.shallow.r, theme.shallow.g, theme.shallow.b)
        waterShader.setUniformf("u_foam", theme.foam.r, theme.foam.g, theme.foam.b)
        waterShader.setUniformf("u_time", time)
        fog(waterShader, theme)
        water.render(waterShader, GL20.GL_TRIANGLES)

        slabs.bind(0)
        deckShader.bind()
        deckShader.setUniformi("u_texture", 0)
        deckShader.setUniformMatrix("u_view", camera.view.combined)
        deckShader.setUniformf("u_deck", theme.deck.r, theme.deck.g, theme.deck.b)
        deckShader.setUniformf("u_leftLane", 0.62f, 0.88f, 1.12f)
        deckShader.setUniformf("u_rightLane", 1.12f, 0.98f, 0.66f)
        deckShader.setUniformf("u_sun", theme.sun.r, theme.sun.g, theme.sun.b)
        fog(deckShader, theme)
        deck.render(deckShader, GL20.GL_TRIANGLES)
    }

    /** Flattens every figure onto the bridge. The stencil makes sure overlaps don't get darker. */
    private fun drawShadows(gl: GL20, theme: Theme) {
        gl.glEnable(GL20.GL_BLEND)
        gl.glBlendFunc(GL20.GL_SRC_ALPHA, GL20.GL_ONE_MINUS_SRC_ALPHA)
        gl.glDepthMask(false)
        gl.glDisable(GL20.GL_CULL_FACE)
        gl.glEnable(GL20.GL_STENCIL_TEST)
        gl.glStencilFunc(GL20.GL_EQUAL, 0, 0xff)
        gl.glStencilOp(GL20.GL_KEEP, GL20.GL_KEEP, GL20.GL_INCR)
        bindSolid(theme, shadow = true)
        for (model in shadowed) model.draw(solid)
        gl.glDisable(GL20.GL_STENCIL_TEST)
        gl.glEnable(GL20.GL_CULL_FACE)
        gl.glDepthMask(true)
        gl.glDisable(GL20.GL_BLEND)
    }

    private fun writeCards(battle: Battle) {
        for (card in battle.lanes.cards) {
            if (card.depth > 56f) continue
            val x = Bridge.worldX(card.laneU, card.depth)
            val z = curvedZ(1f, card.depth) + 0.09f
            val label = if (card.value > 0) "+${card.value}" else card.value.toString()
            text.add(label, if (card.kind == CardKind.PLUS) 0.62f else 0.56f, Color.WHITE) { across, up, out ->
                out[0] = x + across
                out[1] = 0.65f + up
                out[2] = z
            }
        }
    }

    /** Numbers that float up from the squad, always facing the camera. */
    private fun writePops(gl: GL20) {
        val up = camera.view.up
        for (pop in effects.pops) {
            val along = pop.age / Effects.POP_SECONDS
            val big = if (pop.value > 9) 1.5f else 1f
            val size = big * 0.8f * min(1f, 0.5f + along * 5f) * min(1f, (1f - along) * 4f)
            val rise = 3f + 1.7f * along
            text.add(pop.text, size, if (pop.value < 0) MINUS_TEXT else if (pop.value > 9) BONUS_TEXT else PLUS_TEXT) { across, high, out ->
                out[0] = pop.x + across
                out[1] = rise + up.y * high
                out[2] = pop.z + up.z * high
            }
        }
        gl.glDisable(GL20.GL_DEPTH_TEST)
        text.draw(gl, camera.view)
        gl.glEnable(GL20.GL_DEPTH_TEST)
    }

    private fun drawIce(gl: GL20, battle: Battle, theme: Theme) {
        val block = battle.lanes.ice ?: return
        gl.glEnable(GL20.GL_BLEND)
        gl.glBlendFunc(GL20.GL_SRC_ALPHA, GL20.GL_ONE_MINUS_SRC_ALPHA)
        gl.glDepthMask(false)
        bindSolid(theme, shadow = false)
        ice.draw(solid)
        gl.glDepthMask(true)
        gl.glDisable(GL20.GL_BLEND)
        val x = Bridge.worldX(SideLanes.CENTRE, block.depth)
        val z = curvedZ(1f, block.depth) + 1.1f
        val label = block.shownHealth.toString()
        text.add(label, if (label.length > 3) 0.68f else 0.9f, Color.WHITE) { across, up, out ->
            out[0] = x + across
            out[1] = 0.75f + up * 0.85f
            out[2] = z - up * 0.5f
        }
        // The railing must not cut through the number.
        gl.glDisable(GL20.GL_DEPTH_TEST)
        text.draw(gl, camera.view)
        gl.glEnable(GL20.GL_DEPTH_TEST)
    }

    private fun drawGate(gl: GL20, gate: Gate, index: Int, seconds: Float) {
        gateLit[index] += ((if (gate.lit) 1f else 0f) - gateLit[index]) * min(1f, seconds * 10f)
        gl.glEnable(GL20.GL_BLEND)
        gl.glBlendFunc(GL20.GL_SRC_ALPHA, GL20.GL_ONE_MINUS_SRC_ALPHA)
        gl.glDisable(GL20.GL_CULL_FACE)
        gateShader.bind()
        gateShader.setUniformMatrix("u_view", camera.view.combined)
        gateShader.setUniformf("u_lit", gateLit[index])
        gateShader.setUniformf("u_flash", effects.gateFlash[index])
        gateShader.setUniformf("u_time", time)
        gateShader.setUniformf("u_ratio", 2f * Bridge.halfWidth(gate.depth) / GATE_HEIGHTS[index])
        gates[index].render(gateShader, GL20.GL_TRIANGLES)
        gl.glEnable(GL20.GL_CULL_FACE)
        gl.glDisable(GL20.GL_BLEND)
        val half = Bridge.halfWidth(gate.depth)
        val height = GATE_HEIGHTS[index]
        text.add("x${gate.multiplier}", height * 0.66f, Color.WHITE) { across, up, out ->
            out[0] = across
            out[1] = GATE_BASE + height / 2 + up
            out[2] = curvedZ(across / half, gate.depth) + 0.08f
        }
        text.draw(gl, camera.view)
    }

    // ------------------------------------------------------------ shapes that follow the bridge

    private fun deckMesh(): Mesh {
        val across = floatArrayOf(-1.93f, -1f, -0.5f, 0f, 0.5f, 1f, 1.93f)
        val rows = 25
        val vertices = ArrayList<Float>()
        val indices = ArrayList<Short>()
        for (r in 0 until rows) {
            val depth = Models.NEAR_END + (Models.FAR_END - Models.NEAR_END) * r / (rows - 1)
            for (u in across) vertices += listOf(Bridge.worldX(u, depth), 0f, -depth, u, depth)
        }
        for (r in 0 until rows - 1) for (c in 0 until across.size - 1) {
            val a = r * across.size + c
            val d = a + across.size
            indices += listOf(a, a + 1, d + 1, a, d + 1, d).map { it.toShort() }
        }
        return Mesh(
            true, vertices.size / 5, indices.size,
            VertexAttribute(Usage.Position, 3, "a_position"), VertexAttribute(Usage.Generic, 2, "a_lane"),
        ).apply {
            setVertices(vertices.toFloatArray())
            setIndices(indices.toShortArray())
        }
    }

    private fun gateMesh(index: Int): Mesh {
        val steps = 24
        val depth = Bridge.GATE_DEPTHS[index]
        val vertices = ArrayList<Float>()
        val indices = ArrayList<Short>()
        for (s in 0..steps) {
            val u = -0.985f + 1.97f * s / steps
            val x = Bridge.worldX(u, depth)
            val z = curvedZ(u, depth)
            vertices += listOf(x, GATE_BASE, z, s / steps.toFloat(), 0f)
            vertices += listOf(x, GATE_BASE + GATE_HEIGHTS[index], z, s / steps.toFloat(), 1f)
            if (s < steps) {
                val a = s * 2
                indices += listOf(a, a + 2, a + 3, a, a + 3, a + 1).map { it.toShort() }
            }
        }
        return Mesh(
            true, vertices.size / 5, indices.size,
            VertexAttribute(Usage.Position, 3, "a_position"), VertexAttribute(Usage.TextureCoordinates, 2, "a_texCoord0"),
        ).apply {
            setVertices(vertices.toFloatArray())
            setIndices(indices.toShortArray())
        }
    }

    override fun dispose() {
        (figures + zombieShadows + ice).forEach { it.dispose() }
        (gates + deck + water).forEach { it.dispose() }
        listOf(solid, deckShader, waterShader, gateShader, text, glow, slabs, waves).forEach { it.dispose() }
    }

    companion object {
        /** On slow phones, half of the distant zombies are left out. */
        internal fun isDrawn(id: Int, depth: Float, detail: Int): Boolean {
            val from = when (detail) { 2 -> 30f; 3 -> 16f; else -> return true }
            return depth < from || (id * SCRAMBLE ushr 16) % 2 != 0
        }

        /** Spreads neighbouring ids far apart, so that the gaps look random instead of forming lines. */
        private const val SCRAMBLE = 0x2545F491
        private val SIDES = floatArrayOf(-1f, 1f)
        private val GATE_HEIGHTS = floatArrayOf(1.7f, 2.4f, 3.3f)
        private const val GATE_BASE = 0.12f

        /** Zombie clothing, one colour per wave, so tougher waves can be told apart. */
        private val WAVES = listOf(0xC07A62, 0x93B04E, 0x5C9BDA, 0xC06CD8, 0xE0503F, 0x7A6FA8).map { rgb(it) }
        private val RUNNER = rgb(0xF08C2E)
        private val PLUS_CARD = rgb(0x35A8F5)
        private val MINUS_CARD = rgb(0xF0483C)
        private val BONUS_CARD = rgb(0xFFC21A)
        private val PLUS_TEXT = rgb(0x9BE8FF)
        private val MINUS_TEXT = rgb(0xFF8A7A)
        private val BONUS_TEXT = rgb(0xFFE070)

        /** Bullets change colour with every lit gate they pass. */
        private val BULLETS = listOf(0xFFD24A, 0xFF9A2E, 0xFF5A9A, 0xB48CFF).map { rgb(it) }
    }
}
