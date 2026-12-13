package dev.pygym

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/** A string in both interface languages. */
data class Tx(val en: String, val es: String) {
    fun pick(spanish: Boolean) = if (spanish) es else en

    companion object {
        fun from(o: JSONObject) = Tx(o.getString("en"), o.getString("es"))
    }
}

enum class Difficulty(val label: Tx) {
    Beginner(Tx("Beginner", "Principiante")),
    Intermediate(Tx("Intermediate", "Intermedio")),
    Advanced(Tx("Advanced", "Avanzado")),
}

data class Check(val input: String, val expected: String)

data class Lesson(
    val id: String,
    val topicId: String,
    val level: Int,
    val title: Tx,
    val task: Tx,
    val hint: Tx,
    val main: String,
    val utils: String,
    val input: String,
    val expected: String,
    val checks: List<Check>,
) {
    /** XP for the first solve: 20, 30 or 40 by difficulty. */
    val xp get() = 20 + 10 * level
}

data class Topic(val id: String, val level: Int, val title: Tx, val blurb: Tx, val lessons: List<Lesson>) {
    val difficulty get() = Difficulty.entries[level.coerceIn(0, 2)]
}

data class Course(val topics: List<Topic>) {
    val lessons: List<Lesson> = topics.flatMap { it.lessons }
    private val byId = lessons.associateBy { it.id }

    fun lesson(id: String?) = id?.let { byId[it] }
    fun topic(id: String?) = topics.firstOrNull { it.id == id }
    fun next(lesson: Lesson) = lessons.getOrNull(lessons.indexOf(lesson) + 1)
    val totalXp get() = lessons.sumOf { it.xp }

    companion object {
        fun parse(json: String): Course {
            val topics = JSONObject(json).getJSONArray("topics")
            return Course((0 until topics.length()).map { i ->
                val t = topics.getJSONObject(i)
                val id = t.getString("id")
                val level = t.getInt("level")
                val lessons = t.getJSONArray("lessons")
                Topic(id, level, Tx.from(t.getJSONObject("title")), Tx.from(t.getJSONObject("blurb")),
                    (0 until lessons.length()).map { j ->
                        val l = lessons.getJSONObject(j)
                        val checks = l.getJSONArray("checks")
                        Lesson(
                            id = l.getString("id"), topicId = id, level = level,
                            title = Tx.from(l.getJSONObject("title")),
                            task = Tx.from(l.getJSONObject("task")),
                            hint = Tx.from(l.getJSONObject("hint")),
                            main = l.getString("main"), utils = l.getString("utils"),
                            input = l.getString("input"), expected = l.getString("expected"),
                            checks = (0 until checks.length()).map { k ->
                                val c = checks.getJSONObject(k)
                                Check(c.getString("input"), c.getString("expected"))
                            },
                        )
                    })
            })
        }
    }
}

/** The code the learner is editing, ready to be sent to the interpreter. */
data class Draft(val main: String, val utils: String, val input: String, val debug: Boolean = false) {
    fun payload(lesson: Lesson?): String = JSONObject().apply {
        put("files", JSONObject().put("main.py", main).put("utils.py", utils))
        put("input", lesson?.input ?: input)
        put("debug", debug)
        put("expected", lesson?.expected ?: JSONObject.NULL)
        put("checks", JSONArray().apply {
            lesson?.checks?.forEach { put(JSONObject().put("input", it.input).put("expected", it.expected)) }
        })
    }.toString()
}

data class Problem(
    val type: String,
    val message: String,
    val file: String?,
    val line: Int?,
    val column: Int?,
    val traceback: String,
) {
    companion object {
        fun from(o: JSONObject?): Problem? = o?.let {
            Problem(
                type = it.optString("type", "Error"),
                message = it.optString("message"),
                file = it.optStringOrNull("file"),
                line = it.optIntOrNull("line"),
                column = it.optIntOrNull("column"),
                traceback = it.optString("traceback"),
            )
        }
    }
}

data class Step(val file: String, val line: Int, val scope: String, val after: Boolean, val variables: Map<String, String>)

data class FailedCheck(val input: String, val expected: String, val output: String, val error: Problem?)

enum class RunStatus { Ok, Timeout, Stopped, Crash }

/** One run's outcome: the sample's output, error, variables and trace plus extra-case results. */
data class Report(
    val status: RunStatus,
    val output: String = "",
    val problem: Problem? = null,
    val variables: Map<String, String> = emptyMap(),
    val steps: List<Step> = emptyList(),
    val truncated: Boolean = false,
    val failedCheck: FailedCheck? = null,
    val checksPassed: Int = 0,
    val checksTotal: Int = 0,
    val message: String? = null,
    val json: String = "",
) {
    /** Grading rule: no error, every extra case passed, output equal after dropping trailing line feeds. */
    fun passed(lesson: Lesson?) = lesson != null && status == RunStatus.Ok && problem == null &&
        failedCheck == null && output.trimEnd('\n') == lesson.expected

    companion object {
        /** Parses the host's outcome envelope: {"status": "...", "report": {...}, "message": "..."}. */
        fun parse(raw: String): Report {
            val o = try {
                JSONObject(raw)
            } catch (e: Exception) {
                return Report(RunStatus.Crash, message = "Unreadable result", json = raw)
            }
            val status = when (o.optString("status")) {
                "ok" -> RunStatus.Ok
                "timeout" -> RunStatus.Timeout
                "stopped" -> RunStatus.Stopped
                else -> RunStatus.Crash
            }
            val r = o.optJSONObject("report") ?: return Report(status, message = o.optStringOrNull("message"), json = raw)
            if (r.has("internal")) return Report(RunStatus.Crash, message = r.optString("internal"), json = raw)
            val steps = r.optJSONArray("steps") ?: JSONArray()
            val failed = r.optJSONObject("failedCheck")
            return Report(
                status = status,
                output = r.optString("output"),
                problem = Problem.from(r.optJSONObject("error")),
                variables = r.optJSONObject("variables").toStringMap(),
                steps = (0 until steps.length()).map { i ->
                    val s = steps.getJSONObject(i)
                    Step(s.getString("file"), s.getInt("line"), s.getString("scope"), s.optBoolean("after"),
                        s.optJSONObject("variables").toStringMap())
                },
                truncated = r.optBoolean("truncated"),
                failedCheck = failed?.let {
                    FailedCheck(it.optString("input"), it.optString("expected"), it.optString("output"),
                        Problem.from(it.optJSONObject("error")))
                },
                checksPassed = r.optInt("checksPassed"),
                checksTotal = r.optInt("checksTotal"),
                json = raw,
            )
        }

        fun crash(message: String) = Report(
            RunStatus.Crash, message = message,
            json = JSONObject().put("status", "crash").put("message", message).toString(),
        )
    }
}

/** First differing position between expected and actual output, 1-based. Null when they match. */
data class Difference(val line: Int, val column: Int, val expectedLine: String, val actualLine: String)

fun firstDifference(expected: String, actual: String): Difference? {
    val e = expected.trimEnd('\n').split('\n')
    val a = actual.trimEnd('\n').split('\n')
    for (i in 0 until maxOf(e.size, a.size)) {
        val el = e.getOrNull(i)
        val al = a.getOrNull(i)
        if (el == al) continue
        val x = el ?: ""
        val y = al ?: ""
        var c = 0
        while (c < x.length && c < y.length && x[c] == y[c]) c++
        return Difference(i + 1, c + 1, el ?: "", al ?: "")
    }
    return null
}

/** Practical, localized advice for common Python errors. */
fun explain(p: Problem, es: Boolean): String {
    fun t(en: String, sp: String) = if (es) sp else en
    val m = p.message
    val where = p.line?.let { t(" on line $it", " en la línea $it") } ?: ""
    return when (p.type) {
        "SyntaxError" -> when {
            "expected ':'" in m -> t("Add a colon at the end of the marked line$where. Lines starting with if, for, while, def and class need one.",
                "Añade dos puntos al final de la línea marcada$where. Las líneas que empiezan con if, for, while, def y class los necesitan.")
            "unterminated string" in m || "EOL" in m -> t("A string is missing its closing quote$where.",
                "A un texto le falta la comilla de cierre$where.")
            "was never closed" in m || "unmatched" in m || "does not match" in m -> t("Brackets don't balance$where. Every (, [ and { needs a partner.",
                "Los paréntesis no cuadran$where. Cada (, [ y { necesita su pareja.")
            "Did you mean '=='" in m || "cannot assign" in m -> t("Use == to compare values. A single = assigns.",
                "Usa == para comparar valores. Un solo = asigna.")
            else -> t("Python could not read the code$where. Check spelling, quotes, brackets and colons near the mark.",
                "Python no pudo leer el código$where. Revisa ortografía, comillas, paréntesis y dos puntos cerca de la marca.")
        }
        "IndentationError", "TabError" -> when {
            "expected an indented block" in m -> t("The block after a colon needs to be indented by four spaces$where.",
                "El bloque tras los dos puntos debe sangrarse cuatro espacios$where.")
            "unexpected indent" in m -> t("This line is indented but doesn't follow a colon$where. Remove the extra spaces.",
                "Esta línea tiene sangría pero no sigue a dos puntos$where. Quita los espacios extra.")
            else -> t("Indentation is inconsistent$where. Use four spaces per level.",
                "La sangría no es coherente$where. Usa cuatro espacios por nivel.")
        }
        "NameError" -> t("Python doesn't know this name$where. Check the spelling, define it first, or import it.",
            "Python no conoce este nombre$where. Revisa la ortografía, defínelo antes o impórtalo.")
        "TypeError" -> when {
            "can only concatenate str" in m || "must be str" in m -> t("You can't join text and numbers with +. Convert with str(...) or use an f-string.",
                "No puedes unir texto y números con +. Convierte con str(...) o usa una f-string.")
            "unsupported operand" in m -> t("These two values can't be combined with this operator. Check their types — input() always returns text.",
                "Estos dos valores no se pueden combinar con este operador. Revisa sus tipos: input() siempre devuelve texto.")
            "missing" in m && "argument" in m -> t("A function was called with too few arguments. Pass the missing value or give the parameter a default.",
                "Se llamó a una función con menos argumentos de los necesarios. Pasa el valor o da un valor por defecto.")
            "positional argument" in m -> t("A function got more arguments than it accepts. Methods need self as their first parameter.",
                "Una función recibió más argumentos de los que acepta. Los métodos necesitan self como primer parámetro.")
            "not subscriptable" in m || "indices must be" in m -> t("This value can't be indexed that way. Check what type it really is.",
                "Este valor no se puede indexar así. Comprueba qué tipo es realmente.")
            "not callable" in m -> t("You're calling something that isn't a function. Did a variable reuse a function's name?",
                "Estás llamando a algo que no es una función. ¿Una variable reutiliza el nombre de una función?")
            else -> t("A value has the wrong type for this operation$where.", "Un valor tiene un tipo incorrecto para esta operación$where.")
        }
        "ValueError" -> if ("invalid literal" in m) t("The text can't be turned into a number. Check the input or catch ValueError.",
            "El texto no se puede convertir en número. Revisa la entrada o captura ValueError.")
        else t("The value has the right type but an unsuitable content$where.", "El valor tiene el tipo correcto pero un contenido no válido$where.")
        "IndexError" -> t("The index is outside the list. Indexes run from 0 to len - 1.",
            "El índice está fuera de la lista. Los índices van de 0 a len - 1.")
        "KeyError" -> t("That key isn't in the dictionary. Use .get(key, default) or check with `in` first.",
            "Esa clave no está en el diccionario. Usa .get(clave, valor) o comprueba antes con `in`.")
        "ZeroDivisionError" -> t("You divided by zero. Check the divisor before dividing.", "Has dividido entre cero. Comprueba el divisor antes de dividir.")
        "AttributeError" -> t("This object has no such attribute or method$where. Check the spelling and that __init__ sets it.",
            "Este objeto no tiene ese atributo o método$where. Revisa la ortografía y que __init__ lo cree.")
        "FileNotFoundError" -> t("The file doesn't exist yet. Create it with open(name, \"w\") before reading it.",
            "El archivo aún no existe. Créalo con open(nombre, \"w\") antes de leerlo.")
        "EOFError" -> t("input() was called more times than there are input lines.",
            "Se llamó a input() más veces de las líneas de entrada disponibles.")
        "RecursionError" -> t("A function keeps calling itself. Make sure there is a base case that stops it.",
            "Una función se llama a sí misma sin parar. Asegúrate de que haya un caso base.")
        "ModuleNotFoundError", "ImportError" -> t("That module or name isn't available offline. Use the standard library or utils.py.",
            "Ese módulo o nombre no está disponible sin conexión. Usa la biblioteca estándar o utils.py.")
        "OutputLimit" -> t("The program printed too much. Look for a loop that never ends.",
            "El programa imprimió demasiado. Busca un bucle que no termina.")
        else -> t("Read the last line of the traceback; it names the problem$where.",
            "Lee la última línea del traceback; indica el problema$where.")
    }
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

data class Win(val lesson: String, val day: LocalDate)

enum class Badge(val title: Tx, val rule: Tx) {
    FirstSteps(Tx("First steps", "Primeros pasos"), Tx("Solve one exercise", "Resuelve un ejercicio")),
    Summit(Tx("Summit", "Cumbre"), Tx("Complete a whole topic", "Completa un tema entero")),
    OnFire(Tx("On fire", "En racha"), Tx("Practice three days in a row", "Practica tres días seguidos")),
    BugCatcher(Tx("Bug catcher", "Cazabichos"), Tx("Solve “Catch the bug”", "Resuelve «Atrapa el error»")),
    Explorer(Tx("Explorer", "Explorador"), Tx("Earn 200 XP", "Consigue 200 XP")),
    Trailblazer(Tx("Trailblazer", "Pionero"), Tx("Solve every exercise", "Resuelve todos los ejercicios")),
}

data class Progress(
    val solved: Set<String> = emptySet(),
    val xp: Int = 0,
    val level: Int = 1,
    val today: Int = 0,
    val streak: Int = 0,
    val best: Int = 0,
    val badges: Set<Badge> = emptySet(),
) {
    val levelProgress get() = (xp % 100) / 100f

    companion object {
        fun of(course: Course, wins: List<Win>, today: LocalDate): Progress {
            val known = wins.filter { course.lesson(it.lesson) != null }
            val solved = known.map { it.lesson }.toSet()
            val xp = solved.sumOf { course.lesson(it)!!.xp }
            val days = known.map { it.day }.toSortedSet()
            var best = 0
            var run = 0
            var prev: LocalDate? = null
            for (d in days) {
                run = if (prev != null && prev.plusDays(1) == d) run + 1 else 1
                best = maxOf(best, run)
                prev = d
            }
            var cursor = if (today in days) today else today.minusDays(1)
            var streak = 0
            while (cursor in days) {
                streak++
                cursor = cursor.minusDays(1)
            }
            val badges = buildSet {
                if (solved.isNotEmpty()) add(Badge.FirstSteps)
                if (course.topics.any { t -> t.lessons.isNotEmpty() && t.lessons.all { it.id in solved } }) add(Badge.Summit)
                if (best >= 3) add(Badge.OnFire)
                if ("debug" in solved) add(Badge.BugCatcher)
                if (xp >= 200) add(Badge.Explorer)
                if (course.lessons.isNotEmpty() && course.lessons.all { it.id in solved }) add(Badge.Trailblazer)
            }
            return Progress(
                solved = solved, xp = xp, level = 1 + xp / 100,
                today = known.filter { it.day == today }.map { it.lesson }.distinct().size,
                streak = streak, best = best, badges = badges,
            )
        }
    }
}

internal fun JSONObject?.toStringMap(): Map<String, String> {
    if (this == null) return emptyMap()
    val out = LinkedHashMap<String, String>()
    keys().forEach { out[it] = optString(it) }
    return out
}

internal fun JSONObject.optStringOrNull(key: String): String? = if (isNull(key)) null else optString(key)
internal fun JSONObject.optIntOrNull(key: String): Int? = if (isNull(key)) null else optInt(key)
