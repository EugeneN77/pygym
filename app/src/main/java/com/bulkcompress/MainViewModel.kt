package com.bulkcompress

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class Screen { GALLERY, OPTIONS, WORKING, DONE }

data class BatchResult(
    val saved: Int = 0,
    /** Compressing would not have made these smaller, so no copy was written. */
    val skipped: Int = 0,
    val failed: List<String> = emptyList(),
    val bytesBefore: Long = 0,
    val bytesAfter: Long = 0,
    val cancelled: Boolean = false,
) {
    val processed get() = saved + skipped + failed.size
}

data class UiState(
    val screen: Screen = Screen.GALLERY,
    val loading: Boolean = true,
    val photos: List<Photo> = emptyList(),
    val selected: Set<Long> = emptySet(),
    /** Snapshot of the selected photos, taken when leaving the gallery. */
    val batch: List<Photo> = emptyList(),
    val stats: SelectionStats? = null,
    /** Null while the custom size fields are empty or invalid. */
    val resize: Resize? = Resize.Scale(50),
    val quality: Int = 80,
    /** Null while being calculated. */
    val estimatedBytes: Long? = null,
    val estimateFailed: Boolean = false,
    val result: BatchResult = BatchResult(),
)

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val store = PhotoStore(app)
    private val compressor = Compressor(app)

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var optionsJob: Job? = null
    private var estimateJob: Job? = null
    private var batchJob: Job? = null

    fun refresh() {
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            val photos = withContext(Dispatchers.IO) { store.loadAll() }
            val ids = photos.mapTo(HashSet()) { it.id }
            _state.update { it.copy(photos = photos, loading = false, selected = it.selected intersect ids) }
        }
    }

    fun toggle(id: Long) = _state.update {
        it.copy(selected = if (id in it.selected) it.selected - id else it.selected + id)
    }

    fun selectAll() = _state.update { s -> s.copy(selected = s.photos.mapTo(HashSet()) { it.id }) }

    fun clearSelection() = _state.update { it.copy(selected = emptySet()) }

    fun openOptions() {
        val chosen = _state.value.run { photos.filter { it.id in selected } }
        if (chosen.isEmpty()) return
        _state.update { it.copy(screen = Screen.OPTIONS, batch = chosen, stats = null, estimatedBytes = null) }
        optionsJob?.cancel()
        optionsJob = viewModelScope.launch {
            val measured = withContext(Dispatchers.IO) {
                chosen.map { ensureActive(); store.withDimensions(it) }
            }
            _state.update { it.copy(batch = measured, stats = statsOf(measured)) }
            updateEstimate()
        }
    }

    fun setResize(resize: Resize?) {
        _state.update { it.copy(resize = resize) }
        updateEstimate()
    }

    fun setQuality(quality: Int) {
        _state.update { it.copy(quality = quality) }
        updateEstimate()
    }

    /** Compresses a few images of different sizes for real and applies their bytes per pixel to the whole batch. */
    private fun updateEstimate() {
        estimateJob?.cancel()
        _state.update { it.copy(estimatedBytes = null, estimateFailed = false) }
        if (_state.value.stats == null) return // runs again once the batch is measured
        val (batch, resize, quality) = _state.value.run { Triple(batch, resize ?: return, quality) }
        estimateJob = viewModelScope.launch {
            delay(300) // let the slider settle
            val bySize = batch.filter { it.width > 0 && it.height > 0 }.sortedBy { it.bytes }
            val samples = listOf(bySize.size / 6, bySize.size / 2, bySize.size * 5 / 6)
                .distinct().mapNotNull { bySize.getOrNull(it) }
            val estimate = withContext(Dispatchers.Default) {
                var bytes = 0L
                var pixels = 0L
                for (photo in samples) {
                    ensureActive()
                    bytes += attempt {
                        val output = compressor.compress(photo.uri, resize, quality)
                        output.file.length().also { output.file.delete() }
                    } ?: continue
                    pixels += targetSize(photo.width, photo.height, resize).run { width.toLong() * height }
                }
                if (pixels == 0L) null else estimateBytes(batch, resize, bytes.toDouble() / pixels)
            }
            _state.update { it.copy(estimatedBytes = estimate, estimateFailed = estimate == null) }
        }
    }

    fun start() {
        val (batch, resize, quality) = _state.value.run { Triple(batch, resize ?: return, quality) }
        if (batch.isEmpty() || batchJob?.isActive == true) return
        estimateJob?.cancel()
        _state.update { it.copy(screen = Screen.WORKING, result = BatchResult()) }
        batchJob = viewModelScope.launch {
            for (photo in batch) {
                if (_state.value.result.cancelled) break
                val outcome = withContext(Dispatchers.Default) { attempt { compressOne(photo, resize, quality) } }
                _state.update { it.copy(result = it.result.plus(photo, outcome)) }
            }
            _state.update { it.copy(screen = Screen.DONE) }
            refresh()
        }
    }

    /** Returns the new size, or the original size if the copy would not be smaller. */
    private fun compressOne(photo: Photo, resize: Resize, quality: Int): Long {
        val output = compressor.compress(photo.uri, resize, quality)
        try {
            val bytes = output.file.length()
            if (bytes >= photo.bytes) return photo.bytes
            store.saveCopy(output.file, "${photo.name.substringBeforeLast('.')}.${output.extension}", output.mimeType)
            return bytes
        } finally {
            output.file.delete()
        }
    }

    private fun BatchResult.plus(photo: Photo, newBytes: Long?): BatchResult = when {
        newBytes == null -> copy(failed = failed + photo.name)
        newBytes >= photo.bytes -> copy(skipped = skipped + 1)
        else -> copy(saved = saved + 1, bytesBefore = bytesBefore + photo.bytes, bytesAfter = bytesAfter + newBytes)
    }

    /** Stops after the image in progress, so every copy that was written is also counted. */
    fun cancelBatch() = _state.update { it.copy(result = it.result.copy(cancelled = true)) }

    fun backToGallery() {
        optionsJob?.cancel()
        estimateJob?.cancel()
        _state.update {
            it.copy(
                screen = Screen.GALLERY,
                selected = if (it.screen == Screen.DONE) emptySet() else it.selected,
            )
        }
    }

    /** One unreadable, deleted or enormous image must not stop the batch. */
    private inline fun <T : Any> attempt(block: () -> T): T? = try {
        block()
    } catch (e: Exception) {
        null
    } catch (e: OutOfMemoryError) {
        null
    }
}
