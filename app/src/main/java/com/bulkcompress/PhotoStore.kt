package com.bulkcompress

import android.content.ContentResolver
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.graphics.BitmapFactory
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore.Images.Media
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.IOException

/** [width] and [height] are as displayed, i.e. after applying the EXIF rotation. 0 if unknown. */
data class Photo(
    val id: Long,
    val uri: Uri,
    val name: String,
    val bytes: Long,
    val width: Int,
    val height: Int,
)

class PhotoStore(private val context: Context) {
    private val resolver: ContentResolver = context.contentResolver

    /**
     * Images on shared storage, newest first. Leaves out GIFs, which would lose their animation, and our
     * own copies, so "Select all" does not compress them again.
     */
    @Suppress("DEPRECATION") // DATA is the only path column that exists on every supported version
    fun loadAll(): List<Photo> {
        val columns = arrayOf(
            Media._ID, Media.DISPLAY_NAME, Media.SIZE, Media.WIDTH, Media.HEIGHT, Media.ORIENTATION,
        )
        val photos = mutableListOf<Photo>()
        resolver.query(
            Media.EXTERNAL_CONTENT_URI,
            columns,
            "${Media.MIME_TYPE} NOT IN ('image/gif', 'image/svg+xml') AND ${Media.SIZE} > 0 " +
                "AND ${Media.DATA} NOT LIKE ?",
            arrayOf("%/${Environment.DIRECTORY_PICTURES}/$ALBUM/%"),
            "${Media.DATE_ADDED} DESC, ${Media._ID} DESC",
        )?.use { c ->
            while (c.moveToNext()) {
                val id = c.getLong(0)
                val sideways = c.getInt(5) % 180 != 0
                photos += Photo(
                    id = id,
                    uri = ContentUris.withAppendedId(Media.EXTERNAL_CONTENT_URI, id),
                    name = c.getString(1) ?: "image_$id",
                    bytes = c.getLong(2),
                    width = c.getInt(if (sideways) 4 else 3),
                    height = c.getInt(if (sideways) 3 else 4),
                )
            }
        }
        return photos
    }

    /** Reads the file header when MediaStore did not know the dimensions. */
    fun withDimensions(photo: Photo): Photo {
        if (photo.width > 0 && photo.height > 0) return photo
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(photo.uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return photo
            val rotation = resolver.openInputStream(photo.uri)?.use { ExifInterface(it).rotationDegrees } ?: 0
            if (rotation % 180 != 0) photo.copy(width = bounds.outHeight, height = bounds.outWidth)
            else photo.copy(width = bounds.outWidth, height = bounds.outHeight)
        } catch (e: IOException) {
            photo
        } catch (e: SecurityException) {
            photo
        }
    }

    /** Saves [file] as a new image in Pictures/Compressed. Existing files are never overwritten. */
    fun saveCopy(file: File, name: String, mimeType: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) saveScoped(file, name, mimeType)
        else saveLegacy(file, name, mimeType)
    }

    private fun saveScoped(file: File, name: String, mimeType: String) {
        val values = ContentValues().apply {
            put(Media.DISPLAY_NAME, name)
            put(Media.MIME_TYPE, mimeType)
            put(Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/$ALBUM")
            put(Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(Media.EXTERNAL_CONTENT_URI, values)
            ?: throw IOException("Could not create $name")
        try {
            val out = resolver.openOutputStream(uri) ?: throw IOException("Could not write $name")
            out.use { file.inputStream().use { input -> input.copyTo(it) } }
            resolver.update(uri, ContentValues().apply { put(Media.IS_PENDING, 0) }, null, null)
        } catch (e: Exception) {
            resolver.delete(uri, null, null) // our own half-written entry
            throw e
        }
    }

    @Suppress("DEPRECATION")
    private fun saveLegacy(file: File, name: String, mimeType: String) {
        val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM)
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Could not create $dir")
        val stem = name.substringBeforeLast('.')
        val extension = name.substringAfterLast('.')
        var target = File(dir, name)
        var n = 1
        while (!target.createNewFile()) target = File(dir, "$stem (${n++}).$extension")
        try {
            file.copyTo(target, overwrite = true)
        } catch (e: IOException) {
            target.delete()
            throw e
        }
        MediaScannerConnection.scanFile(context, arrayOf(target.path), arrayOf(mimeType), null)
    }

    companion object {
        const val ALBUM = "Compressed"
    }
}
