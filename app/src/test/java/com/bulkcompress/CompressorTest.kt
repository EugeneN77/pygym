package com.bulkcompress

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** SDK 27 exercises the BitmapFactory path, 34 the ImageDecoder path. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [27, 34])
class CompressorTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    private val compressor = Compressor(app)

    /** Left half red, right half blue. */
    private fun source(format: Bitmap.CompressFormat, alpha: Boolean = false): File {
        val bitmap = Bitmap.createBitmap(400, 200, Bitmap.Config.ARGB_8888)
        for (y in 0 until 200) for (x in 0 until 400) {
            bitmap.setPixel(x, y, if (alpha && y < 100) 0 else if (x < 200) Color.RED else Color.BLUE)
        }
        bitmap.setHasAlpha(alpha)
        return File.createTempFile("source", null, app.cacheDir)
            .also { file -> file.outputStream().use { bitmap.compress(format, 100, it) } }
    }

    private fun decode(file: File) = BitmapFactory.decodeFile(file.path)

    @Test fun `resizes to jpeg`() {
        val out = compressor.compress(Uri.fromFile(source(Bitmap.CompressFormat.JPEG)), Resize.Scale(50), 80)
        assertEquals("image/jpeg", out.mimeType)
        assertEquals(200 to 100, decode(out.file).run { width to height })
    }

    @Test fun `applies rotation, keeps date and drops location`() {
        val file = source(Bitmap.CompressFormat.JPEG)
        ExifInterface(file).apply {
            setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_ROTATE_90.toString())
            setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, "2024:05:06 07:08:09")
            setLatLong(51.5, -0.1)
            saveAttributes()
        }
        val out = compressor.compress(Uri.fromFile(file), Resize.MaxSize(null, 200), 90)
        val image = decode(out.file)
        assertEquals(100 to 200, image.width to image.height)
        // Rotated 90 degrees clockwise, the left (red) half ends up on top.
        assertTrue(Color.red(image.getPixel(50, 20)) > 200)
        assertTrue(Color.blue(image.getPixel(50, 180)) > 200)
        val exif = ExifInterface(out.file)
        assertEquals("2024:05:06 07:08:09", exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL))
        assertEquals(0, exif.rotationDegrees)
        assertNull(exif.latLong)
    }

    @Test fun `transparent png stays transparent`() {
        val out = compressor.compress(Uri.fromFile(source(Bitmap.CompressFormat.PNG, alpha = true)), Resize.Scale(50), 80)
        assertEquals("image/webp", out.mimeType)
        assertEquals(0, Color.alpha(decode(out.file).getPixel(50, 10)))
    }

    @Test fun `unreadable file throws and leaves no temp file`() {
        val bad = File(app.cacheDir, "bad.jpg").apply { writeText("not an image") }
        val before = app.cacheDir.list()!!.size
        assertThrows(Exception::class.java) { compressor.compress(Uri.fromFile(bad), Resize.Scale(50), 80) }
        assertEquals(before, app.cacheDir.list()!!.size)
    }
}
