package com.bulkcompress

import android.Manifest.permission.READ_MEDIA_IMAGES
import android.Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
import android.Manifest.permission.READ_EXTERNAL_STORAGE
import android.Manifest.permission.WRITE_EXTERNAL_STORAGE
import android.app.Application
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PhotoAccessTest {
    private val app: Application = RuntimeEnvironment.getApplication()

    @Test fun `asks for the right permissions on each Android version`() {
        assertEquals(listOf(READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE), PhotoAccess.toRequest(28))
        assertEquals(listOf(READ_EXTERNAL_STORAGE), PhotoAccess.toRequest(32))
        assertEquals(listOf(READ_MEDIA_IMAGES), PhotoAccess.toRequest(33))
        assertEquals(listOf(READ_MEDIA_IMAGES, READ_MEDIA_VISUAL_USER_SELECTED), PhotoAccess.toRequest(34))
    }

    @Test fun `selected photos only does not count as access`() {
        assertFalse(PhotoAccess.isGranted(app))
        assertFalse(PhotoAccess.isPartial(app))
        shadowOf(app).grantPermissions(READ_MEDIA_VISUAL_USER_SELECTED)
        assertFalse(PhotoAccess.isGranted(app))
        assertTrue(PhotoAccess.isPartial(app))
        shadowOf(app).grantPermissions(READ_MEDIA_IMAGES)
        assertTrue(PhotoAccess.isGranted(app))
        assertFalse(PhotoAccess.isPartial(app))
    }
}
