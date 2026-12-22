package com.bulkcompress

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.IOException

class Compressor(private val context: Context) {

    data class Output(val file: File, val mimeType: String, val extension: String)

    /**
     * Writes a resized, re-encoded version of [uri] to a temporary file, which the caller must delete.
     * Transparent images become WebP so they stay transparent; everything else becomes JPEG.
     */
    fun compress(uri: Uri, resize: Resize, quality: Int): Output {
        val bitmap = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) decode(uri, resize)
        else decodeLegacy(uri, resize)
        val file = File.createTempFile("compress", null, context.cacheDir)
        try {
            val transparent = bitmap.hasAlpha()
            val format = when {
                !transparent -> Bitmap.CompressFormat.JPEG
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> Bitmap.CompressFormat.WEBP_LOSSY
                else -> @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP
            }
            val encoded = file.outputStream().use { bitmap.compress(format, quality, it) }
            if (!encoded) throw IOException("Could not encode $uri")
            copyExif(uri, file)
            return if (transparent) Output(file, "image/webp", "webp") else Output(file, "image/jpeg", "jpg")
        } catch (e: Throwable) {
            file.delete()
            throw e
        } finally {
            bitmap.recycle()
        }
    }

    /** ImageDecoder applies the EXIF rotation itself and handles HEIC consistently. */
    @RequiresApi(Build.VERSION_CODES.P)
    private fun decode(uri: Uri, resize: Resize): Bitmap =
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
            val target = targetSize(info.size.width, info.size.height, resize)
            decoder.setTargetSize(target.width, target.height)
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }

    private fun decodeLegacy(uri: Uri, resize: Resize): Bitmap {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open(uri).use { BitmapFactory.decodeStream(it, null, options) }
        if (options.outWidth <= 0 || options.outHeight <= 0) throw IOException("Not a readable image: $uri")
        val exif = open(uri).use { ExifInterface(it) }

        val sideways = exif.rotationDegrees % 180 != 0
        val stored = Dimensions(options.outWidth, options.outHeight)
        val shown = if (sideways) Dimensions(stored.height, stored.width) else stored
        val target = targetSize(shown.width, shown.height, resize)
        // The bitmap is scaled before rotating, so the target has to be in stored orientation.
        val scaledTarget = if (sideways) Dimensions(target.height, target.width) else target

        options.inJustDecodeBounds = false
        options.inSampleSize = sampleSizeFor(stored, scaledTarget)
        val decoded = open(uri).use { BitmapFactory.decodeStream(it, null, options) }
            ?: throw IOException("Could not decode $uri")
        val matrix = Matrix().apply {
            postScale(scaledTarget.width / decoded.width.toFloat(), scaledTarget.height / decoded.height.toFloat())
            if (exif.isFlipped) postScale(-1f, 1f)
            postRotate(exif.rotationDegrees.toFloat())
        }
        val result = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        if (result !== decoded) {
            // A rotated bitmap may be flagged as having alpha even if the source had none.
            result.setHasAlpha(decoded.hasAlpha())
            decoded.recycle()
        }
        return result
    }

    /** Keeps capture details. Orientation is already baked in, and location is deliberately not copied. */
    private fun copyExif(from: Uri, to: File) {
        try {
            val source = open(from).use { ExifInterface(it) }
            val target = ExifInterface(to)
            var changed = false
            for (tag in KEPT_TAGS) {
                source.getAttribute(tag)?.let { target.setAttribute(tag, it); changed = true }
            }
            if (changed) target.saveAttributes()
        } catch (e: IOException) {
            // Metadata is a nice-to-have; saveAttributes restores the file if it fails.
        }
    }

    private fun open(uri: Uri) =
        context.contentResolver.openInputStream(uri) ?: throw IOException("Could not open $uri")

    private companion object {
        val KEPT_TAGS = listOf(
            ExifInterface.TAG_DATETIME,
            ExifInterface.TAG_DATETIME_ORIGINAL,
            ExifInterface.TAG_DATETIME_DIGITIZED,
            ExifInterface.TAG_OFFSET_TIME,
            ExifInterface.TAG_OFFSET_TIME_ORIGINAL,
            ExifInterface.TAG_OFFSET_TIME_DIGITIZED,
            ExifInterface.TAG_MAKE,
            ExifInterface.TAG_MODEL,
            ExifInterface.TAG_LENS_MODEL,
            ExifInterface.TAG_F_NUMBER,
            ExifInterface.TAG_EXPOSURE_TIME,
            ExifInterface.TAG_PHOTOGRAPHIC_SENSITIVITY,
            ExifInterface.TAG_FOCAL_LENGTH,
        )
    }
}
