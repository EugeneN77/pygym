package app.blokkies.ui

import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.PuzzleSpec
import app.blokkies.puzzle.Style
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Every piece of text the app shows, in English and Afrikaans (from the prototype). */
class Strings(
    val locale: Locale,
    val today: String, val styleA: String, val styleB: String,
    val endless: String, val endlessSub: String,
    val newPuzzle: String, val recent: String, val notStarted: String, val solved: String,
    val pct: (Int) -> String, val across: String, val down: String,
    val check: String, val revealLetter: String, val revealWord: String, val clear: String,
    val clearSure: String, val clues: String,
    val allRight: String, val wrongN: (Int) -> String,
    val solvedTitle: String, val solvedIn: (String) -> String, val next: String, val home: String,
    val penHello: String, val fingerOn: String, val fingerOff: String,
    val notRight: String, val writeInSquare: String,
    val daily: String, val puzzleN: (Int) -> String, val letters: (Int) -> String,
    val langName: String,
    val pickStyle: String, val pickStyleSub: String,
    val settings: String, val language: String, val style: String, val play: String,
    val descA: String, val descB: String, val saved: String,
    val difficulty: String, val easy: String, val medium: String, val hard: String, val expert: String,
    val easyD: String, val mediumD: String, val hardD: String, val expertD: String,
    val given: String,
    // Only on Android: button labels for screen readers, and a few extra lines.
    val back: String, val menu: String, val keyboard: String, val pen: String, val delete: String,
    val zoomIn: String, val zoomOut: String, val wholePage: String, val prevClue: String, val nextClue: String,
    val pickLanguage: String, val handwriting: String, val handwritingReady: String, val handwritingBasic: String,
    val fingerWrites: String, val fingerWritesD: String, val licences: String,
) {
    fun styleName(s: Style) = if (s == Style.ARROW) styleA else styleB
    fun styleDesc(s: Style) = if (s == Style.ARROW) descA else descB
    fun diffName(d: Difficulty) = when (d) { Difficulty.EASY -> easy; Difficulty.MEDIUM -> medium; Difficulty.HARD -> hard; Difficulty.EXPERT -> expert }
    /** "Daily · 20 Dec" or "Puzzle 4821". */
    fun puzzleTitle(spec: PuzzleSpec): String =
        spec.date?.let { "$daily · " + it.format(DateTimeFormatter.ofPattern("d MMM", locale)).trimEnd('.') } ?: puzzleN(spec.number!!)

    /** The top bar's title: puzzle and difficulty. */
    fun playTitle(spec: PuzzleSpec) = "${puzzleTitle(spec)} · ${diffName(spec.difficulty)}"

    /** The title printed on the page: difficulty and puzzle. */
    fun pageTitle(spec: PuzzleSpec) = "${diffName(spec.difficulty)} · ${puzzleTitle(spec)}"

    fun diffDesc(d: Difficulty) = when (d) { Difficulty.EASY -> easyD; Difficulty.MEDIUM -> mediumD; Difficulty.HARD -> hardD; Difficulty.EXPERT -> expertD }

    companion object {
        fun of(lang: Lang) = if (lang == Lang.AF) af else en

        val en = Strings(
            locale = Locale.forLanguageTag("en-ZA"),
            today = "Today", styleA = "Clues in the grid", styleB = "Newspaper",
            endless = "Endless puzzles", endlessSub = "A fresh grid every time. They never run out.",
            newPuzzle = "New puzzle", recent = "Continue", notStarted = "Not started", solved = "Solved",
            pct = { "$it% done" }, across = "Across", down = "Down",
            check = "Check puzzle", revealLetter = "Reveal letter", revealWord = "Reveal word", clear = "Clear all",
            clearSure = "Tap again to clear", clues = "All clues",
            allRight = "No mistakes so far", wrongN = { "$it wrong, marked in red" },
            solvedTitle = "Solved!", solvedIn = { "Finished in $it" }, next = "Next puzzle", home = "Home",
            penHello = "Pen found. Write capital letters straight into the squares.",
            fingerOn = "Finger writing on. Move the page with two fingers.", fingerOff = "Finger writing off",
            notRight = "Not right?", writeInSquare = "Write inside a white square",
            daily = "Daily", puzzleN = { "Puzzle $it" }, letters = { "$it letters" },
            langName = "English",
            pickStyle = "Choose a puzzle style", pickStyleSub = "You can change this any time in Settings.",
            settings = "Settings", language = "Language", style = "Puzzle style", play = "Play",
            descA = "Clues sit in the squares. Arrows point to the answers.",
            descB = "Numbered squares with Across and Down clues.",
            saved = "Your choices are remembered on this device.",
            difficulty = "Difficulty", easy = "Easy", medium = "Medium", hard = "Hard", expert = "Expert",
            easyD = "Short words, about a quarter of the letters filled in, mistakes shown as you go.",
            mediumD = "All words, a few letters filled in.",
            hardD = "Longer words, no letters filled in.",
            expertD = "The longest words, no letters filled in and no reveal.",
            given = "That letter is already filled in",
            back = "Back", menu = "Menu", keyboard = "Keyboard", pen = "Finger writing", delete = "Delete",
            zoomIn = "Zoom in", zoomOut = "Zoom out", wholePage = "Whole page", prevClue = "Previous clue", nextClue = "Next clue",
            pickLanguage = "Choose your language", handwriting = "Handwriting",
            handwritingReady = "Handwriting reader ready", handwritingBasic = "Basic reader until the download finishes",
            fingerWrites = "Write with your finger", fingerWritesD = "Move the page with two fingers instead.",
            licences = "Fonts: Libre Franklin and Archivo Narrow, SIL Open Font License.",
        )

        val af = Strings(
            locale = Locale.forLanguageTag("af-ZA"),
            today = "Vandag", styleA = "Leidrade in die rooster", styleB = "Koerantstyl",
            endless = "Eindelose raaisels", endlessSub = "Elke keer ’n nuwe rooster. Hulle raak nooit op nie.",
            newPuzzle = "Nuwe raaisel", recent = "Gaan voort", notStarted = "Nog nie begin nie", solved = "Opgelos",
            pct = { "$it% klaar" }, across = "Dwars", down = "Af",
            check = "Kontroleer", revealLetter = "Wys letter", revealWord = "Wys woord", clear = "Vee alles uit",
            clearSure = "Tik weer om uit te vee", clues = "Alle leidrade",
            allRight = "Nog geen foute nie", wrongN = { "$it verkeerd, in rooi gemerk" },
            solvedTitle = "Opgelos!", solvedIn = { "Klaar in $it" }, next = "Volgende raaisel", home = "Tuis",
            penHello = "Pen gevind. Skryf hoofletters direk in die blokkies.",
            fingerOn = "Vingerskrif aan. Skuif die bladsy met twee vingers.", fingerOff = "Vingerskrif af",
            notRight = "Verkeerd?", writeInSquare = "Skryf binne ’n wit blokkie",
            daily = "Daagliks", puzzleN = { "Raaisel $it" }, letters = { "$it letters" },
            langName = "Afrikaans",
            pickStyle = "Kies ’n raaiselstyl", pickStyleSub = "Jy kan dit enige tyd in Instellings verander.",
            settings = "Instellings", language = "Taal", style = "Raaiselstyl", play = "Speel",
            descA = "Leidrade staan in die blokkies. Pyltjies wys na die antwoorde.",
            descB = "Genommerde blokkies met leidrade Dwars en Af.",
            saved = "Jou keuses word op hierdie toestel onthou.",
            difficulty = "Moeilikheidsgraad", easy = "Maklik", medium = "Gemiddeld", hard = "Moeilik", expert = "Kenner",
            easyD = "Kort woorde, sowat ’n kwart van die letters ingevul, foute word dadelik gewys.",
            mediumD = "Alle woorde, ’n paar letters ingevul.",
            hardD = "Langer woorde, geen letters ingevul nie.",
            expertD = "Die langste woorde, geen letters ingevul nie en geen wys-hulp nie.",
            given = "Daardie letter is reeds ingevul",
            back = "Terug", menu = "Kieslys", keyboard = "Sleutelbord", pen = "Vingerskrif", delete = "Vee uit",
            zoomIn = "Zoem in", zoomOut = "Zoem uit", wholePage = "Hele bladsy", prevClue = "Vorige leidraad", nextClue = "Volgende leidraad",
            pickLanguage = "Kies jou taal", handwriting = "Handskrif",
            handwritingReady = "Handskrifleser gereed", handwritingBasic = "Eenvoudige leser tot die aflaai klaar is",
            fingerWrites = "Skryf met jou vinger", fingerWritesD = "Skuif die bladsy dan met twee vingers.",
            licences = "Lettertipes: Libre Franklin en Archivo Narrow, SIL Open Font License.",
        )
    }
}

/** Minutes and seconds, like 4:07. */
fun formatTime(s: Int) = "${s / 60}:${(s % 60).toString().padStart(2, '0')}"
