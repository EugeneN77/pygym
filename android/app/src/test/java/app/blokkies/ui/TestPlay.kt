package app.blokkies.ui

import app.blokkies.data.Progress
import app.blokkies.data.ProgressStore
import app.blokkies.data.RecentStore
import app.blokkies.ink.Recogniser
import app.blokkies.ink.Stroke
import app.blokkies.puzzle.PuzzleFactory
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.TestWords
import app.blokkies.ui.play.PlayViewModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.rules.TemporaryFolder
import java.io.File

/** A play view model with a few answers filled in, one wrong, ready the moment it is made. */
fun testPlayViewModel(spec: PuzzleSpec, tmp: TemporaryFolder): PlayViewModel {
    val p = PuzzleFactory.make(spec, TestWords.of(spec.lang.code))
    val store = ProgressStore(tmp.newFolder())
    val e = CharArray(p.size) { ' ' }
    for (w in p.words.take(6)) for (i in p.cellsOf(w)) e[i] = p.solution[i]
    p.words.getOrNull(7)?.let { w -> p.cellsOf(w).firstOrNull()?.let { e[it] = 'Q' } }
    store.save(spec.key, Progress(String(e), 754, false))
    val un = CoroutineScope(Dispatchers.Unconfined)
    return PlayViewModel(
        spec, { p }, store, RecentStore(File(tmp.root, "r.json")),
        object : Recogniser { override suspend fun recognise(strokes: List<Stroke>) = emptyList<Char>() },
        scope = un, background = Dispatchers.Unconfined,
    )
}
