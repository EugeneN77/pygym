package com.bulkcompress

import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class Dimensions(val width: Int, val height: Int)

data class SelectionStats(
    val count: Int,
    val totalBytes: Long,
    val averageBytes: Long,
    /** Null when no image reported usable dimensions. */
    val averageDimensions: Dimensions?,
)

sealed interface Resize {
    data class Scale(val percent: Int) : Resize

    /** Fit inside the given box, keeping aspect ratio. A null side is unconstrained. */
    data class MaxSize(val width: Int?, val height: Int?) : Resize
}

fun statsOf(photos: List<Photo>): SelectionStats {
    val total = photos.sumOf { it.bytes }
    val measured = photos.filter { it.width > 0 && it.height > 0 }
    return SelectionStats(
        count = photos.size,
        totalBytes = total,
        averageBytes = if (photos.isEmpty()) 0 else total / photos.size,
        averageDimensions = if (measured.isEmpty()) null else Dimensions(
            measured.map { it.width }.average().roundToInt(),
            measured.map { it.height }.average().roundToInt(),
        ),
    )
}

/** Output size for a [width]x[height] image. Never enlarges and never returns a zero side. */
fun targetSize(width: Int, height: Int, resize: Resize): Dimensions {
    val factor = when (resize) {
        is Resize.Scale -> resize.percent / 100.0
        is Resize.MaxSize -> min(
            resize.width?.let { it.toDouble() / width } ?: 1.0,
            resize.height?.let { it.toDouble() / height } ?: 1.0,
        )
    }.coerceAtMost(1.0)
    return Dimensions(
        max(1, (width * factor).roundToInt()),
        max(1, (height * factor).roundToInt()),
    )
}

/** Expected size of the whole batch. Copies that would not be smaller are never written, hence the cap. */
fun estimateBytes(photos: List<Photo>, resize: Resize, bytesPerPixel: Double): Long = photos.sumOf { photo ->
    if (photo.width <= 0 || photo.height <= 0) return@sumOf photo.bytes
    val target = targetSize(photo.width, photo.height, resize)
    min(photo.bytes, (target.width.toDouble() * target.height * bytesPerPixel).toLong())
}

/** Largest power-of-two subsampling that still leaves at least [target] pixels on each side. */
fun sampleSizeFor(source: Dimensions, target: Dimensions): Int {
    var sample = 1
    while (source.width / (sample * 2) >= target.width && source.height / (sample * 2) >= target.height) {
        sample *= 2
    }
    return sample
}

fun formatBytes(bytes: Long): String = when {
    bytes >= 1_000_000_000 -> String.format(Locale.getDefault(), "%.2f GB", bytes / 1e9)
    bytes >= 1_000_000 -> String.format(Locale.getDefault(), "%.1f MB", bytes / 1e6)
    bytes >= 1_000 -> String.format(Locale.getDefault(), "%.0f KB", bytes / 1e3)
    else -> "$bytes B"
}
