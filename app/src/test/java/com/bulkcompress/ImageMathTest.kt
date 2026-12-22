package com.bulkcompress

import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ImageMathTest {
    private fun photo(bytes: Long, w: Int, h: Int) = Photo(1, Uri.EMPTY, "a.jpg", bytes, w, h)

    @Test fun `averages file size and dimensions`() {
        val stats = statsOf(listOf(photo(1000, 100, 200), photo(3000, 300, 400)))
        assertEquals(SelectionStats(2, 4000, 2000, Dimensions(200, 300)), stats)
    }

    @Test fun `unknown dimensions are left out of the average`() {
        val stats = statsOf(listOf(photo(1000, 100, 200), photo(3000, 0, 0)))
        assertEquals(Dimensions(100, 200), stats.averageDimensions)
        assertEquals(2000, stats.averageBytes)
        assertNull(statsOf(listOf(photo(1, 0, 0))).averageDimensions)
    }

    @Test fun `scales by percentage`() =
        assertEquals(Dimensions(2000, 1500), targetSize(4000, 3000, Resize.Scale(50)))

    @Test fun `max size keeps aspect ratio using the tighter side`() {
        assertEquals(Dimensions(1000, 750), targetSize(4000, 3000, Resize.MaxSize(1000, 1000)))
        assertEquals(Dimensions(750, 1000), targetSize(3000, 4000, Resize.MaxSize(1000, 1000)))
        assertEquals(Dimensions(800, 600), targetSize(4000, 3000, Resize.MaxSize(null, 600)))
    }

    @Test fun `never enlarges and never reaches zero`() {
        assertEquals(Dimensions(400, 300), targetSize(400, 300, Resize.MaxSize(1000, null)))
        assertEquals(Dimensions(25, 1), targetSize(100, 1, Resize.Scale(25)))
    }

    @Test fun `subsampling never drops below the target`() {
        assertEquals(4, sampleSizeFor(Dimensions(4000, 3000), Dimensions(1000, 750)))
        assertEquals(2, sampleSizeFor(Dimensions(4000, 3000), Dimensions(1001, 751)))
        assertEquals(1, sampleSizeFor(Dimensions(4000, 3000), Dimensions(4000, 3000)))
    }

    @Test fun `estimate scales with output pixels and is capped at the original size`() {
        val batch = listOf(photo(1_000_000, 1000, 1000), photo(4_000_000, 2000, 1000), photo(100, 1000, 1000))
        // Half size at 0.2 bytes per pixel: 50 000 + 100 000, and the last one stays at 100.
        assertEquals(150_100L, estimateBytes(batch, Resize.Scale(50), bytesPerPixel = 0.2))
    }

    @Test fun `estimate leaves unmeasurable images at their original size`() =
        assertEquals(500L, estimateBytes(listOf(photo(500, 0, 0)), Resize.Scale(50), bytesPerPixel = 0.2))
}
