package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Test

class SettingsMenuTest {
    private val menu = SettingsMenu(Settings())

    @Test
    fun startsOnSpeedWithUnchangedDraft() {
        assertEquals(MenuRow.SPEED, menu.selected)
        assertEquals(Settings(), menu.draft)
    }

    @Test
    fun upDownMoveSelectionAndClamp() {
        repeat(5) { menu.move(Dir.DOWN) }
        assertEquals(MenuRow.CONTROLS, menu.selected)
        menu.move(Dir.UP)
        assertEquals(MenuRow.VIBRATE, menu.selected)
        repeat(5) { menu.move(Dir.UP) }
        assertEquals(MenuRow.SPEED, menu.selected)
    }

    @Test
    fun leftRightStepSpeedWithinRange() {
        menu.move(Dir.RIGHT)
        assertEquals(4, menu.draft.speed)
        repeat(3) { menu.move(Dir.RIGHT) }
        assertEquals(5, menu.draft.speed)
        repeat(6) { menu.move(Dir.LEFT) }
        assertEquals(1, menu.draft.speed)
    }

    @Test
    fun leftOrRightToggleTwoValueRows() {
        menu.select(MenuRow.EDGES)
        menu.move(Dir.RIGHT)
        assertEquals(Edges.WRAP, menu.draft.edges)
        menu.move(Dir.LEFT)
        assertEquals(Edges.WALLS, menu.draft.edges)

        menu.step(MenuRow.VIBRATE, +1)
        assertEquals(false, menu.draft.vibrate)
        menu.step(MenuRow.CONTROLS, -1)
        assertEquals(ControlMode.TOUCH, menu.draft.controls)
    }

    @Test
    fun valueTexts() {
        assertEquals("WALLS", menu.valueText(MenuRow.EDGES))
        assertEquals("ON", menu.valueText(MenuRow.VIBRATE))
        assertEquals("ARROWS", menu.valueText(MenuRow.CONTROLS))
        menu.step(MenuRow.EDGES, 1); menu.step(MenuRow.VIBRATE, 1); menu.step(MenuRow.CONTROLS, 1)
        assertEquals("WRAP", menu.valueText(MenuRow.EDGES))
        assertEquals("OFF", menu.valueText(MenuRow.VIBRATE))
        assertEquals("TOUCH", menu.valueText(MenuRow.CONTROLS))
    }

    @Test
    fun hintFollowsControls() {
        assertEquals("TAP OR USE D-PAD", menu.hint())
        menu.step(MenuRow.CONTROLS, 1)
        assertEquals("TAP OR SWIPE PAD", menu.hint())
    }

    @Test
    fun soundIsNotAMenuRow() {
        assertEquals(listOf("SPEED", "EDGES", "VIBRATE", "CONTROLS"), MenuRow.entries.map { it.label })
    }
}
