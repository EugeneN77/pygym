package com.example.ironlotus

import com.example.ironlotus.TestKit.hold
import com.example.ironlotus.TestKit.run
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FighterTest {
    @Test
    fun startsIdleOnTheFloorWithFullHealth() {
        val f = TestKit.kai(100f, 1)
        assertEquals(FState.IDLE, f.state)
        assertEquals(0f, f.y, 0f)
        assertEquals(MAX_HP, f.hp)
    }

    @Test
    fun walksForwardFasterThanBack() {
        val m = TestKit.match(px = 60f, ex = 200f)
        m.hold(10, p = Input(h = 1))
        val forward = m.player.x - 60f
        val m2 = TestKit.match(px = 100f, ex = 200f)
        m2.hold(10, p = Input(h = -1))
        val back = 100f - m2.player.x
        assertTrue(forward > 0 && back > 0)
        assertTrue(forward > back)
    }

    @Test
    fun jumpArcReturnsToFloor() {
        val m = TestKit.match(px = 60f, ex = 200f)
        m.run(1, p = Input(v = 1))
        var peak = 0f
        repeat(80) { m.step(Input.NONE, Input.NONE); peak = maxOf(peak, m.player.y) }
        assertTrue("peak $peak", peak > 25f)
        assertEquals(0f, m.player.y, 0f)
        assertEquals(FState.IDLE, m.player.state)
    }

    @Test
    fun heldButtonDoesNotRepeat() {
        val m = TestKit.match(px = 60f, ex = 200f)
        var attackFrames = 0
        repeat(90) {
            m.step(Input(punch = true), Input.NONE)
            if (m.player.state == FState.ATTACK) attackFrames++
        }
        assertEquals(Roster.KAI.moveFor(Btn.PUNCH, Stick.NEUTRAL)!!.total, attackFrames)
        assertEquals(FState.IDLE, m.player.state)
    }

    @Test
    fun crouchHoldsWhileDownIsHeld() {
        val m = TestKit.match(px = 60f, ex = 200f)
        m.hold(5, p = Input(v = -1))
        assertEquals(FState.CROUCH, m.player.state)
        assertEquals(Stance.CROUCH, m.player.stance)
        m.hold(1)
        assertEquals(FState.IDLE, m.player.state)
    }

    @Test
    fun movePicksByStickDirection() {
        val k = Roster.KAI
        assertEquals(Pose.PUNCH_MID, k.moveFor(Btn.PUNCH, Stick.NEUTRAL)!!.pose)
        assertEquals(Pose.PUNCH_HIGH, k.moveFor(Btn.PUNCH, Stick.FORWARD)!!.pose)
        assertEquals(Pose.PUNCH_LOW, k.moveFor(Btn.PUNCH, Stick.DOWN)!!.pose)
        assertEquals(Pose.KICK_MID, k.moveFor(Btn.KICK, Stick.NEUTRAL)!!.pose)
        assertEquals(Pose.KICK_HIGH, k.moveFor(Btn.KICK, Stick.FORWARD)!!.pose)
        assertEquals(Pose.SWEEP, k.moveFor(Btn.KICK, Stick.DOWN)!!.pose)
        assertEquals(Pose.FLY_KICK, k.moveFor(Btn.KICK, Stick.AIR)!!.pose)
        assertEquals(Pose.AIR_PUNCH, k.moveFor(Btn.PUNCH, Stick.AIR)!!.pose)
    }
}
