package app.blokkies.ui.home

import app.blokkies.data.Progress
import app.blokkies.data.Settings
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.ui.Strings
import java.time.Clock

/** How far along a puzzle is. */
sealed interface Status {
    data object NotStarted : Status
    data class Started(val percent: Int) : Status
    data object Solved : Status

    fun text(s: Strings) = when (this) {
        NotStarted -> s.notStarted
        is Started -> s.pct(percent)
        Solved -> s.solved
    }
}

data class HomeItem(val spec: PuzzleSpec, val status: Status)

/** What the Home screen shows: today's puzzle and the endless puzzles to continue. */
data class HomeUi(val todaySpec: PuzzleSpec, val todayStatus: Status, val continueList: List<HomeItem>)

fun statusOf(p: Progress?): Status = when {
    p == null -> Status.NotStarted
    p.solved -> Status.Solved
    p.percent > 0 -> Status.Started(p.percent)
    else -> Status.NotStarted
}

/** Home for the current [settings] (language and style must be chosen): today by [clock]. */
fun homeState(settings: Settings, clock: Clock, recent: List<String>, progressOf: (String) -> Progress?): HomeUi {
    val lang = requireNotNull(settings.lang)
    val style = requireNotNull(settings.style)
    val today = PuzzleSpec.daily(lang, style, settings.difficulty, clock)
    val items = recent.asSequence()
        .mapNotNull { runCatching { PuzzleSpec.fromKey(it) }.getOrNull() }
        .filter { !it.isDaily && it.lang == lang && it.style == style && it.difficulty == settings.difficulty }
        .take(6)
        .map { HomeItem(it, statusOf(progressOf(it.key))) }
        .toList()
    return HomeUi(today, statusOf(progressOf(today.key)), items)
}
