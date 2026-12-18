package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Test

class ControlModeTest {
    @Test
    fun parsesSavedValues() {
        assertEquals(ControlMode.DPAD, ControlMode.fromPref("DPAD"))
        assertEquals(ControlMode.TOUCH, ControlMode.fromPref("TOUCH"))
    }

    @Test
    fun missingOrUnknownFallsBackToDpad() {
        assertEquals(ControlMode.DPAD, ControlMode.fromPref(null))
        assertEquals(ControlMode.DPAD, ControlMode.fromPref("joystick"))
    }
}
