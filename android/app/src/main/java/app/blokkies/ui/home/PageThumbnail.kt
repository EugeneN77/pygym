package app.blokkies.ui.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import app.blokkies.data.Progress
import app.blokkies.puzzle.Puzzle
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.ui.page.Page
import app.blokkies.ui.page.PageDrawState
import app.blokkies.ui.page.PageRenderer
import app.blokkies.ui.theme.LocalChrome

/** Where screens get puzzles from (the app's cache, or straight from the generator in tests). */
fun interface PuzzleSource {
    suspend fun puzzle(spec: PuzzleSpec): Puzzle
}

/** A page renderer whose text sizes are page units (density 1); the canvas scale does the rest. */
@Composable
fun rememberPageRenderer(): PageRenderer {
    val resolver = LocalFontFamilyResolver.current
    return remember(resolver) { PageRenderer(TextMeasurer(resolver, Density(1f, 1f), LayoutDirection.Ltr, 64)) }
}

/** The squares as saved: filled-in letters from the puzzle, the rest from [saved]. */
fun entriesFor(p: Puzzle, saved: Progress?): CharArray = CharArray(p.size) { i ->
    when {
        p.given[i] -> p.solution[i]
        !p.isLetter(i) -> ' '
        saved != null && i < saved.entries.length && saved.entries[i] in 'A'..'Z' -> saved.entries[i]
        else -> ' '
    }
}

/** A small picture of the whole page, with any letters already filled in. */
@Composable
fun PageThumbnail(spec: PuzzleSpec, source: PuzzleSource, title: String, progressOf: (String) -> Progress?, modifier: Modifier = Modifier) {
    val colors = LocalChrome.current.page
    val renderer = rememberPageRenderer()
    val puzzle by produceState<Puzzle?>(null, spec.key) { value = source.puzzle(spec) }
    val draw = remember(puzzle, title, colors) {
        puzzle?.let { PageDrawState(entries = entriesFor(it, progressOf(spec.key)), title = title, colors = colors) }
    }
    Canvas(modifier.fillMaxWidth().aspectRatio(Page.W / Page.H).border(1.dp, Color(0xFFD6D2C9))) {
        val p = puzzle ?: return@Canvas
        val d = draw ?: return@Canvas
        val k = size.width / Page.W
        scale(k, k, Offset.Zero) { renderer.draw(this, p, d) }
    }
}
