package com.bulkcompress

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import kotlin.math.roundToInt

@Composable
fun AccessScreen(partial: Boolean, onTryAgain: () -> Unit, onOpenSettings: () -> Unit) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Photo access needed", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(16.dp))
        Text(
            if (partial) "You allowed only selected photos. Bulk Compress needs access to all photos to continue."
            else "Bulk Compress needs access to your photos to continue. Images never leave your device.",
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(32.dp))
        Button(onTryAgain, Modifier.fillMaxWidth()) { Text("Try again") }
        OutlinedButton(onOpenSettings, Modifier.fillMaxWidth()) { Text("Open Settings") }
        Spacer(Modifier.height(16.dp))
        Text(
            "If Android no longer shows the prompt, allow photos under Settings > Permissions.",
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
fun MainScreen(viewModel: MainViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    when (state.screen) {
        Screen.GALLERY -> GalleryScreen(state, viewModel)
        Screen.OPTIONS -> OptionsScreen(state, viewModel)
        Screen.WORKING -> WorkingScreen(state, viewModel::cancelBatch)
        Screen.DONE -> DoneScreen(state, viewModel::backToGallery)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GalleryScreen(state: UiState, viewModel: MainViewModel) {
    val count = state.selected.size
    BackHandler(enabled = count > 0) { viewModel.clearSelection() }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(if (count == 0) "Select images" else "$count selected") },
                actions = {
                    if (count > 0) TextButton(viewModel::clearSelection) { Text("Clear") }
                    if (count < state.photos.size) TextButton(viewModel::selectAll) { Text("Select all") }
                },
            )
        },
        bottomBar = {
            Button(
                viewModel::openOptions,
                Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp),
                enabled = count > 0,
            ) { Text("Continue") }
        },
    ) { padding ->
        if (state.photos.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(padding), Alignment.Center) {
                if (state.loading) CircularProgressIndicator() else Text("No images on this device")
            }
        } else {
            LazyVerticalGrid(
                GridCells.Adaptive(110.dp),
                Modifier.padding(padding),
                contentPadding = PaddingValues(2.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                items(state.photos, key = { it.id }) { photo ->
                    Thumbnail(photo, photo.id in state.selected) { viewModel.toggle(photo.id) }
                }
            }
        }
    }
}

@Composable
private fun Thumbnail(photo: Photo, selected: Boolean, onToggle: () -> Unit) {
    val primary = MaterialTheme.colorScheme.primary
    Box(
        Modifier
            .aspectRatio(1f)
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .toggleable(selected, role = Role.Checkbox) { onToggle() }
            .semantics { contentDescription = photo.name },
    ) {
        AsyncImage(photo.uri, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        if (selected) {
            Box(Modifier.fillMaxSize().background(primary.copy(alpha = 0.3f)).border(4.dp, primary))
            Box(
                Modifier.align(Alignment.TopEnd).padding(8.dp).size(24.dp).background(primary, CircleShape),
                Alignment.Center,
            ) { Text("✓", color = MaterialTheme.colorScheme.onPrimary) }
        }
        Text(
            formatBytes(photo.bytes),
            Modifier.align(Alignment.BottomStart).background(Color.Black.copy(alpha = 0.6f)).padding(horizontal = 4.dp),
            color = Color.White,
            style = MaterialTheme.typography.labelSmall,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OptionsScreen(state: UiState, viewModel: MainViewModel) {
    BackHandler(onBack = viewModel::backToGallery)
    var custom by rememberSaveable { mutableStateOf(state.resize !is Resize.Scale) }
    val initial = state.resize as? Resize.MaxSize
    var maxWidth by rememberSaveable { mutableStateOf(initial?.width?.toString().orEmpty()) }
    var maxHeight by rememberSaveable { mutableStateOf(initial?.height?.toString().orEmpty()) }

    fun applyCustom() {
        val width = maxWidth.toIntOrNull()?.takeIf { it > 0 }
        val height = maxHeight.toIntOrNull()?.takeIf { it > 0 }
        viewModel.setResize(if (width == null && height == null) null else Resize.MaxSize(width, height))
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Resize options") },
                actions = { TextButton(viewModel::backToGallery) { Text("Back") } },
            )
        },
        bottomBar = {
            Button(
                viewModel::start,
                Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(16.dp),
                enabled = state.resize != null && state.stats != null,
            ) { Text("Compress ${state.batch.size} image${if (state.batch.size == 1) "" else "s"}") }
        },
    ) { padding ->
        Column(
            Modifier.padding(padding).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatsCard(state.stats)

            Text("Size", style = MaterialTheme.typography.titleMedium)
            Column(Modifier.selectableGroup()) {
                for (percent in listOf(100, 75, 50, 25)) {
                    val result = state.stats?.averageDimensions
                        ?.let { targetSize(it.width, it.height, Resize.Scale(percent)) }
                        ?.let { "  (avg ${it.width} × ${it.height})" }.orEmpty()
                    Choice(
                        (if (percent == 100) "Original" else "$percent%") + result,
                        !custom && (state.resize as? Resize.Scale)?.percent == percent,
                    ) {
                        custom = false
                        viewModel.setResize(Resize.Scale(percent))
                    }
                }
                Choice("Custom maximum", custom) {
                    custom = true
                    applyCustom()
                }
            }
            if (custom) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    PixelField("Max width", maxWidth, Modifier.weight(1f)) { maxWidth = it; applyCustom() }
                    PixelField("Max height", maxHeight, Modifier.weight(1f)) { maxHeight = it; applyCustom() }
                }
                Text(
                    "Fill in one or both. Proportions are kept and images are never enlarged.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }

            Text("Quality: ${state.quality}%", style = MaterialTheme.typography.titleMedium)
            Slider(
                value = state.quality.toFloat(),
                onValueChange = { value ->
                    val quality = (value / 5).roundToInt() * 5
                    if (quality != state.quality) viewModel.setQuality(quality)
                },
                modifier = Modifier.semantics { contentDescription = "Quality" },
                valueRange = 10f..100f,
                steps = 17,
            )

            Text(
                when {
                    state.resize == null -> "Enter a maximum width or height"
                    state.estimateFailed -> "Could not estimate the result"
                    state.estimatedBytes == null || state.stats == null -> "Estimating…"
                    else -> "Estimated: ${formatBytes(state.stats.totalBytes)} → about ${formatBytes(state.estimatedBytes)}"
                },
                fontWeight = FontWeight.Bold,
            )
            Text(
                "Copies are saved to Pictures/${PhotoStore.ALBUM}. Originals are not changed.",
                Modifier.padding(bottom = 16.dp),
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

@Composable
private fun StatsCard(stats: SelectionStats?) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (stats == null) {
                Text("Measuring images…")
                return@Column
            }
            StatRow("Images", stats.count.toString())
            StatRow("Average file size", formatBytes(stats.averageBytes))
            StatRow("Average dimensions", stats.averageDimensions?.let { "${it.width} × ${it.height}" } ?: "Unknown")
            StatRow("Total size", formatBytes(stats.totalBytes))
        }
    }
}

@Composable
private fun StatRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        Text(label)
        Text(value, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun Choice(label: String, selected: Boolean, onSelect: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().selectable(selected, role = Role.RadioButton, onClick = onSelect).padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected, onClick = null)
        Text(label)
    }
}

@Composable
private fun PixelField(label: String, value: String, modifier: Modifier, onChange: (String) -> Unit) {
    OutlinedTextField(
        value,
        { text -> onChange(text.filter { it in '0'..'9' }.take(5)) },
        modifier,
        label = { Text(label) },
        suffix = { Text("px") },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
    )
}

@Composable
private fun WorkingScreen(state: UiState, onCancel: () -> Unit) {
    BackHandler {} // leaving is done with Cancel, so a stray swipe cannot stop the batch
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
    val done = state.result.processed
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp),
        Arrangement.spacedBy(24.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        Text("Compressing $done of ${state.batch.size}", style = MaterialTheme.typography.headlineSmall)
        LinearProgressIndicator({ done / state.batch.size.toFloat() }, Modifier.fillMaxWidth())
        Text("Keep the app open until this finishes.", style = MaterialTheme.typography.bodySmall)
        OutlinedButton(onCancel, enabled = !state.result.cancelled) {
            Text(if (state.result.cancelled) "Cancelling…" else "Cancel")
        }
    }
}

@Composable
private fun DoneScreen(state: UiState, onDone: () -> Unit) {
    BackHandler(onBack = onDone)
    val result = state.result
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(32.dp),
        Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        Text(if (result.cancelled) "Cancelled" else "Done", style = MaterialTheme.typography.headlineMedium)
        if (result.saved > 0) {
            val percent = 100 - (result.bytesAfter * 100.0 / result.bytesBefore).roundToInt()
            Text("${formatBytes(result.bytesBefore)} → ${formatBytes(result.bytesAfter)}", style = MaterialTheme.typography.titleLarge)
            Text("Copies are $percent% smaller than the originals")
            Text("${result.saved} saved to Pictures/${PhotoStore.ALBUM}")
        } else {
            Text("No copies were saved")
        }
        if (result.skipped > 0) {
            Text("${result.skipped} skipped: a copy would not be smaller", textAlign = TextAlign.Center)
        }
        if (result.failed.isNotEmpty()) {
            Text(
                "${result.failed.size} could not be compressed: " +
                    result.failed.take(5).joinToString() + if (result.failed.size > 5) "…" else "",
                color = MaterialTheme.colorScheme.error,
                textAlign = TextAlign.Center,
            )
        }
        Button(onDone, Modifier.fillMaxWidth().padding(top = 16.dp)) { Text("Compress more") }
    }
}
