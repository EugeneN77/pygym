package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SnakeGameTest {

    /** Places food at each given cell in turn, then at the first free cell. */
    private fun foodAt(vararg cells: Cell): (List<Cell>) -> Cell {
        val queue = ArrayDeque(cells.toList())
        return { free -> queue.removeFirstOrNull()?.takeIf { it in free } ?: free.first() }
    }

    private fun started(vararg food: Cell) =
        SnakeGame(pickFood = foodAt(*food)).apply { start() }

    @Test
    fun startsWithLengthThreeMovingRight() {
        val g = started()
        assertEquals(State.RUNNING, g.state)
        assertEquals(listOf(Cell(10, 12), Cell(9, 12), Cell(8, 12)), g.snake)
        g.tick()
        assertEquals(Cell(11, 12), g.snake.first())
    }

    @Test
    fun movesOneCellPerTick() {
        val g = started()
        g.tick(); g.tick()
        assertEquals(listOf(Cell(12, 12), Cell(11, 12), Cell(10, 12)), g.snake)
        assertEquals(0, g.score)
    }

    @Test
    fun eatingGrowsAndScores() {
        val g = started(Cell(11, 12))
        assertTrue(g.tick())
        assertEquals(4, g.snake.size)
        assertEquals(1, g.score)
        assertEquals(Cell(11, 12), g.snake.first())
    }

    @Test
    fun wallCollisionEndsGame() {
        val g = started()
        repeat(9) { g.tick() }
        assertEquals(State.RUNNING, g.state)
        assertEquals(Cell(19, 12), g.snake.first())
        g.tick()
        assertEquals(State.OVER, g.state)
        assertEquals(Cell(19, 12), g.snake.first())
    }

    @Test
    fun selfCollisionEndsGame() {
        val g = started(Cell(11, 12), Cell(12, 12))
        g.tick(); g.tick()
        g.turn(Dir.DOWN); g.tick()
        g.turn(Dir.LEFT); g.tick()
        g.turn(Dir.UP); g.tick()
        assertEquals(State.OVER, g.state)
    }

    @Test
    fun reverseTurnIgnored() {
        val g = started()
        g.turn(Dir.LEFT)
        g.tick()
        assertEquals(Cell(11, 12), g.snake.first())
        assertEquals(State.RUNNING, g.state)
    }

    @Test
    fun bufferedTurnsApplyOnConsecutiveTicks() {
        val g = started()
        g.turn(Dir.UP)
        g.turn(Dir.LEFT)
        g.tick()
        assertEquals(Cell(10, 11), g.snake.first())
        g.tick()
        assertEquals(Cell(9, 11), g.snake.first())
        assertEquals(State.RUNNING, g.state)
    }

    @Test
    fun canFollowOwnTail() {
        val g = started(Cell(11, 12))
        g.tick()
        g.turn(Dir.DOWN); g.tick()
        g.turn(Dir.LEFT); g.tick()
        g.turn(Dir.UP); g.tick()
        assertEquals(State.RUNNING, g.state)
        assertEquals(Cell(10, 12), g.snake.first())
    }

    @Test
    fun foodNeverOnSnake() {
        // 4x1 board: snake fills cells 0..2, so the only legal food cell is (3,0).
        repeat(20) {
            val g = SnakeGame(cols = 4, rows = 1).apply { start() }
            assertEquals(Cell(3, 0), g.food)
        }
    }

    @Test
    fun fullBoardEndsGame() {
        val g = SnakeGame(cols = 4, rows = 1).apply { start() }
        assertTrue(g.tick())
        assertEquals(4, g.snake.size)
        assertNull(g.food)
        assertEquals(State.OVER, g.state)
    }

    @Test
    fun pauseStopsMovement() {
        val g = started()
        g.togglePause()
        assertEquals(State.PAUSED, g.state)
        assertFalse(g.tick())
        assertEquals(Cell(10, 12), g.snake.first())
        g.togglePause()
        assertEquals(State.RUNNING, g.state)
        g.tick()
        assertEquals(Cell(11, 12), g.snake.first())
    }

    @Test
    fun pauseOnlyAffectsRunningGame() {
        val g = SnakeGame()
        g.pause()
        assertEquals(State.READY, g.state)
    }

    @Test
    fun speedIncreasesWithScore() {
        lateinit var g: SnakeGame
        g = SnakeGame(cols = 40, rows = 5, pickFood = { free ->
            val h = g.snake.first()
            Cell(h.x + 1, h.y).takeIf { it in free } ?: free.first()
        })
        g.start()
        assertEquals(180L, g.tickMillis())
        g.tick()
        assertEquals(172L, g.tickMillis())
        repeat(13) { g.tick() }
        assertEquals(14, g.score)
        assertEquals(70L, g.tickMillis())
    }

    @Test
    fun restartAfterGameOverResets() {
        val g = started(Cell(11, 12))
        repeat(10) { g.tick() }
        assertEquals(State.OVER, g.state)
        g.start()
        assertEquals(State.RUNNING, g.state)
        assertEquals(0, g.score)
        assertEquals(3, g.snake.size)
    }

    @Test
    fun speedLevelsFollowTable() {
        val g = started()
        val expected = mapOf(1 to 260L, 2 to 220L, 3 to 180L, 4 to 140L, 5 to 110L)
        for ((level, ms) in expected) {
            g.speed = level
            assertEquals("level $level", ms, g.tickMillis())
        }
        g.speed = 9
        assertEquals(5, g.speed)
        g.speed = 0
        assertEquals(1, g.speed)
    }

    @Test
    fun slowLevelStepsAndFloors() {
        lateinit var g: SnakeGame
        g = SnakeGame(cols = 40, rows = 5, pickFood = { free ->
            val h = g.snake.first()
            Cell(h.x + 1, h.y).takeIf { it in free } ?: free.first()
        })
        g.speed = 1
        g.start()
        g.tick()
        assertEquals(250L, g.tickMillis())
        repeat(15) { g.tick() }
        assertEquals(110L, g.tickMillis())
    }

    @Test
    fun wrapModeCrossesEdge() {
        val g = started()
        g.wrap = true
        repeat(9) { g.tick() }
        assertEquals(Cell(19, 12), g.snake.first())
        g.tick()
        assertEquals(State.RUNNING, g.state)
        assertEquals(Cell(0, 12), g.snake.first())
    }

    @Test
    fun wrapCrossesTopEdge() {
        val g = started()
        g.wrap = true
        g.turn(Dir.UP)
        repeat(13) { g.tick() }
        assertEquals(Cell(10, 23), g.snake.first())
        assertEquals(State.RUNNING, g.state)
    }

    @Test
    fun wrapStillDiesOnSelf() {
        val g = SnakeGame(cols = 4, rows = 3, pickFood = foodAt(Cell(3, 1), Cell(0, 0)))
        g.wrap = true
        g.start()
        g.tick()                       // eats at (3,1), length 4
        g.turn(Dir.UP); g.tick()       // (3,0)
        g.tick()                       // wraps to (3,2)
        assertEquals(State.RUNNING, g.state)
        g.tick()                       // (3,1) is body
        assertEquals(State.OVER, g.state)
    }
}
