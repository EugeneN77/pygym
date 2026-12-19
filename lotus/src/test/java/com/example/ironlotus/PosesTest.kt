package com.example.ironlotus

import com.example.ironlotus.TestKit.hold
import com.example.ironlotus.TestKit.run
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class PosesTest {
    @Test
    fun everyPoseHasASkeleton() {
        for (p in Pose.entries) assertTrue(p.name, Poses.of(p).top > 0f)
    }

    @Test
    fun standingMatchesBodyHeight() {
        assertTrue(abs(Poses.of(Pose.IDLE).top - STAND_H) <= 4f)
        assertTrue(Poses.of(Pose.CROUCH).top <= CROUCH_H + 3f)
        assertTrue(Poses.of(Pose.CROUCH_GUARD).top <= CROUCH_H + 3f)
    }

    @Test
    fun strikesLandWhereTheyHit() {
        for ((key, m) in Roster.BASIC) {
            val s = Poses.of(m.pose)
            val limb = if (key.btn == Btn.PUNCH) Joint.HAND_F else Joint.FOOT_F
            assertTrue("${m.pose} reach ${s.x(limb)} vs ${m.reach}", abs(s.x(limb) - m.reach) <= 3f)
            assertTrue("${m.pose} height ${s.y(limb)} vs ${m.height}", abs(s.y(limb) - m.height) <= 6f)
        }
    }

    @Test
    fun attackWindsUpThenRecovers() {
        val m = TestKit.match(px = 60f, ex = 200f)
        m.run(1, p = Input(kick = true))
        val start = Poses.forFighter(m.player, 0)
        assertTrue(start.x(Joint.FOOT_F) < 12f)
        m.hold(7)
        val out = Poses.forFighter(m.player, 0)
        assertEquals(Poses.of(Pose.KICK_MID).x(Joint.FOOT_F), out.x(Joint.FOOT_F), 0.01f)
    }

    @Test
    fun displayedPoseFollowsState() {
        val m = TestKit.match(px = 60f, ex = 200f)
        m.hold(3, p = Input(v = -1))
        assertEquals(Pose.CROUCH, Poses.poseOf(m.player))
        m.hold(3, p = Input(h = 1))
        assertEquals(Pose.WALK, Poses.poseOf(m.player))
        m.run(2, p = Input(v = 1))
        assertEquals(Pose.JUMP, Poses.poseOf(m.player))
        val k = TestKit.match(px = 100f, ex = 120f)
        k.run(8, p = Input(punch = true))
        assertEquals(Pose.HIT, Poses.poseOf(k.enemy))
        assertEquals(Pose.PUNCH_MID, Poses.poseOf(k.player))
    }

    @Test
    fun everyFighterHasALook() {
        val all = listOf(Roster.KAI) + Roster.opponents
        val gis = all.map { Looks.of(it).gi }.toSet()
        assertEquals(all.size, gis.size)
    }
}
