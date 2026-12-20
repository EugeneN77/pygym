package com.hivesiege.game.engine

import org.junit.Assert.assertEquals
import org.junit.Test

class FormationTest {
    @Test
    fun formationStepInterval_scalesWithAlive() {
        val f = Formation(64f)
        assertEquals(55, f.aliveCount)
        assertEquals(55 * 0.016f, f.stepInterval(), 1e-4f)

        for (r in 0 until Config.ROWS) for (c in 0 until Config.COLS) {
            if (!(r == 0 && c == 0)) f.kill(r, c)
        }
        assertEquals(1, f.aliveCount)
        assertEquals(1f / 60f, f.stepInterval(), 1e-4f)
    }

    @Test
    fun formation_dropsAndReverses_atEdge() {
        val f = Formation(64f)
        val span = (Config.COLS - 1) * Config.CELL_W
        f.originX = Config.W - Config.EDGE_MARGIN - Config.ENEMY_W / 2 - span
        f.dir = 1
        f.step()
        assertEquals(64f + Config.DROP_Y, f.originY, 1e-4f)
        assertEquals(-1, f.dir)
    }

    @Test
    fun formation_stepsSideways_inside() {
        val f = Formation(64f)
        val x0 = f.originX
        f.step()
        assertEquals(x0 + Config.STEP_X, f.originX, 1e-4f)
        assertEquals(64f, f.originY, 1e-4f)
    }

    @Test
    fun waveStartY_lowersThenCaps() {
        assertEquals(64f, waveStartY(1), 1e-4f)
        assertEquals(72f, waveStartY(2), 1e-4f)
        assert(waveStartY(50) <= 120f)
    }
}
