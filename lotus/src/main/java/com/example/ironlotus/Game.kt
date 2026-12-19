package com.example.ironlotus

import kotlin.math.max
import kotlin.random.Random

enum class Phase { TITLE, INTRO, FIGHT, KO, RESULT, GAME_OVER, ENDING }

/** Sound cues raised during a [Game.step]. */
enum class Cue { START, HIT, BLOCK, KO, SPECIAL, WIN, LOSE, COIN }

data class Bonus(val ko: Int, val time: Int, val perfect: Int) {
    val total: Int get() = ko + time + perfect
}

/** Produces the opponent's input each frame. */
typealias Brain = (self: Fighter, foe: Fighter, match: Match) -> Input

const val INTRO_FRAMES = 150
const val KO_FRAMES = 120
const val RESULT_FRAMES = 180
const val ENDING_FRAMES = 420
const val GAME_OVER_FRAMES = 240
const val START_LIVES = 3
const val LADDER = 5

private val defaultBrain: (CharacterSpec, Int, Random) -> Brain = { spec, _, rng ->
    val ai = Ai(spec.ai, rng)
    val brain: Brain = { self, foe, match -> ai.input(self, foe, match) }
    brain
}

/** The whole arcade flow: title, ladder of bouts, results, ending and game over. */
class Game(
    private val rng: Random,
    hi: Int,
    private val brainFor: (spec: CharacterSpec, loop: Int, rng: Random) -> Brain = defaultBrain,
) {
    var phase = Phase.TITLE
        private set
    var phaseTimer = 0
        private set
    var stage = 1
        private set
    var lives = START_LIVES
        private set
    var score = 0
        private set
    var hi = hi
        private set
    var match: Match? = null
        private set
    var bonus: Bonus? = null
        private set
    var won = false
        private set
    val cues = mutableListOf<Cue>()

    val loop: Int get() = (stage - 1) / LADDER
    val opponent: CharacterSpec get() = Roster.opponents[(stage - 1) % LADDER]

    private var brain: Brain = { _, _, _ -> Input.NONE }
    private var prevButtons = false

    fun step(input: Input) {
        cues.clear()
        phaseTimer++
        val buttons = input.punch || input.kick || input.special
        val press = buttons && !prevButtons
        prevButtons = buttons
        when (phase) {
            Phase.TITLE -> if (press) {
                stage = 1
                lives = START_LIVES
                score = 0
                cues += Cue.COIN
                startBout()
            }
            Phase.INTRO -> if (phaseTimer >= INTRO_FRAMES) {
                cues += Cue.START
                enter(Phase.FIGHT)
            }
            Phase.FIGHT -> {
                val m = match!!
                m.step(input, brain(m.enemy, m.player, m))
                collect(m)
                if (m.result != null) enter(Phase.KO)
            }
            Phase.KO -> {
                val m = match!!
                m.step(Input.NONE, Input.NONE)
                collect(m)
                if (phaseTimer >= KO_FRAMES) settle(m)
            }
            Phase.RESULT -> if (phaseTimer >= RESULT_FRAMES) next()
            Phase.ENDING -> if (phaseTimer >= ENDING_FRAMES || (press && phaseTimer > 60)) {
                stage++
                startBout()
            }
            Phase.GAME_OVER -> if (phaseTimer >= GAME_OVER_FRAMES || (press && phaseTimer > 60)) {
                match = null
                enter(Phase.TITLE)
            }
        }
        hi = max(hi, score)
    }

    private fun enter(p: Phase) {
        phase = p
        phaseTimer = 0
    }

    private fun startBout() {
        val spec = opponent.harder(loop)
        match = Match(Fighter(Roster.KAI, 70f, 1), Fighter(spec, 170f, -1), rng)
        brain = brainFor(spec, loop, rng)
        bonus = null
        enter(Phase.INTRO)
    }

    private fun collect(m: Match) {
        for (e in m.frameEvents) when (e) {
            is Event.Hit -> {
                cues += Cue.HIT
                if (e.attacker === m.player) score += e.move.score
            }
            is Event.Block -> cues += Cue.BLOCK
            is Event.Ko, Event.TimeOver -> cues += Cue.KO
            is Event.Special -> cues += Cue.SPECIAL
            is Event.Throw -> Unit
        }
    }

    private fun settle(m: Match) {
        won = m.result == Winner.PLAYER
        if (won) {
            val byKo = m.enemy.hp == 0
            val b = Bonus(
                ko = if (byKo) 1000 * stage else 0,
                time = 10 * (m.timerFrames / FPS),
                perfect = if (m.player.hp == MAX_HP) 2000 else 0,
            )
            bonus = b
            score += b.total
            cues += Cue.WIN
        } else {
            bonus = null
            lives--
            cues += Cue.LOSE
        }
        enter(Phase.RESULT)
    }

    private fun next() {
        when {
            !won && lives <= 0 -> enter(Phase.GAME_OVER)
            !won -> startBout()
            stage % LADDER == 0 -> enter(Phase.ENDING)
            else -> {
                stage++
                startBout()
            }
        }
    }
}
