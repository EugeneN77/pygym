package com.hivesiege.game

import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config as RConfig

@RunWith(RobolectricTestRunner::class)
@RConfig(sdk = [34])
class HighScoreStoreTest {
    @Test
    fun keepsOnlyTheBestScore_acrossInstances() {
        val ctx = RuntimeEnvironment.getApplication()
        val store = HighScoreStore(ctx)
        assertEquals(0, store.load())
        store.save(1200)
        store.save(300)
        assertEquals(1200, HighScoreStore(ctx).load())
    }
}
