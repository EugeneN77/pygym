package com.example.ironlotus

import kotlin.random.Random

/** Helpers shared by the combat tests. */
object TestKit {
    fun kai(x: Float, facing: Int) = Fighter(Roster.KAI, x, facing)

    /** Player at [px] facing right, opponent at [ex] facing left, both Kai unless [enemy] is given. */
    fun match(px: Float = 100f, ex: Float = 120f, enemy: CharacterSpec = Roster.KAI) =
        Match(Fighter(Roster.KAI, px, 1), Fighter(enemy, ex, -1), Random(1))

    /** Steps [n] frames with the given inputs (buttons are only "pressed" on the first frame). */
    fun Match.run(n: Int, p: Input = Input.NONE, e: Input = Input.NONE) {
        repeat(n) { i ->
            step(if (i == 0) p else p.copy(punch = false, kick = false, special = false),
                 if (i == 0) e else e.copy(punch = false, kick = false, special = false))
        }
    }

    /** Steps [n] frames holding the given inputs every frame. */
    fun Match.hold(n: Int, p: Input = Input.NONE, e: Input = Input.NONE) = repeat(n) { step(p, e) }
}
