package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Test

class ButtonRowTest {
    private fun labels(state: State, inSettings: Boolean = false, sound: Boolean = true) =
        ButtonRowView.labelsFor(state, inSettings, sound)

    @Test
    fun centrePillFollowsGameState() {
        assertEquals(RowLabels(Glyph.SOUND_ON, Glyph.PLAY, "PLAY", Glyph.GEAR), labels(State.READY))
        assertEquals(RowLabels(Glyph.SOUND_ON, Glyph.PAUSE, "PAUSE", Glyph.GEAR), labels(State.RUNNING))
        assertEquals(RowLabels(Glyph.SOUND_ON, Glyph.PLAY, "RESUME", Glyph.GEAR), labels(State.PAUSED))
        assertEquals(RowLabels(Glyph.SOUND_ON, Glyph.PLAY, "PLAY", Glyph.GEAR), labels(State.OVER))
    }

    @Test
    fun settingsShowDoneAndClose() {
        assertEquals(RowLabels(Glyph.SOUND_ON, Glyph.CHECK, "DONE", Glyph.CLOSE), labels(State.PAUSED, inSettings = true))
    }

    @Test
    fun soundOffShowsMutedSpeaker() {
        assertEquals(Glyph.SOUND_OFF, labels(State.READY, sound = false).left)
    }

    @Test
    fun hitZonesSplitAtThePillEdges() {
        assertEquals(RowButton.LEFT, ButtonRowView.buttonAt(300f, centreX = 500f, pillHalf = 150f))
        assertEquals(RowButton.CENTRE, ButtonRowView.buttonAt(500f, centreX = 500f, pillHalf = 150f))
        assertEquals(RowButton.CENTRE, ButtonRowView.buttonAt(640f, centreX = 500f, pillHalf = 150f))
        assertEquals(RowButton.RIGHT, ButtonRowView.buttonAt(700f, centreX = 500f, pillHalf = 150f))
    }
}
