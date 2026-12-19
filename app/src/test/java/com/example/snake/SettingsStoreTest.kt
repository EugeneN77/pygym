package com.example.snake

import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SettingsStoreTest {
    private val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("snake", 0)
    private val store = SettingsStore(prefs)

    @Test
    fun defaultsWhenEmpty() {
        assertEquals(Settings(speed = 3, edges = Edges.WALLS, vibrate = true, controls = ControlMode.DPAD, sound = true), store.load())
    }

    @Test
    fun roundTrip() {
        val s = Settings(speed = 5, edges = Edges.WRAP, vibrate = false, controls = ControlMode.TOUCH, sound = false)
        store.save(s)
        assertEquals(s, SettingsStore(prefs).load())
    }

    @Test
    fun loadClampsSpeed() {
        prefs.edit().putInt("speed", 9).commit()
        assertEquals(5, store.load().speed)
        prefs.edit().putInt("speed", -2).commit()
        assertEquals(1, store.load().speed)
    }

    @Test
    fun readsExistingControlsKey() {
        prefs.edit().putString("controls", "TOUCH").commit()
        assertEquals(ControlMode.TOUCH, store.load().controls)
    }
}
