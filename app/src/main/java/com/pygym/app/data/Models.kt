package com.pygym.app.data

import org.json.JSONArray
import org.json.JSONObject

enum class Level(val label: String) {
    BEGINNER("Beginner"), INTERMEDIATE("Intermediate"), ADVANCED("Advanced");

    companion object {
        fun parse(s: String) = entries.firstOrNull { it.label.equals(s, true) } ?: BEGINNER
    }
}

data class Example(val title: String, val code: String, val output: String, val runnable: Boolean = true)

data class Question(
    val prompt: String,
    val code: String?,
    val options: List<String>,
    val answer: Int,
    val explanation: String,
)

data class Lesson(
    val id: Int,
    val moduleId: Int,
    val number: Int,
    val title: String,
    val level: Level,
    val summary: String,
    val body: String,
    val examples: List<Example>,
    val quiz: List<Question>,
)

data class Module(
    val id: Int,
    val title: String,
    val level: Level,
    val description: String,
    val lessons: List<Lesson>,
)

/** A question together with where it came from, so missed questions can be reviewed later. */
data class QuizItem(val lessonId: Int, val index: Int, val question: Question) {
    val key: String get() = "$lessonId:$index"
}

/** An auto-graded coding exercise. [testsJson] is passed to the Python grader as-is. */
data class Challenge(
    val id: Int,
    val moduleId: Int,
    val title: String,
    val prompt: String,
    val starter: String,
    val testLabels: List<String>,
    val testsJson: String,
    val hint: String,
    val solution: String,
)

data class Course(val modules: List<Module>, val challenges: List<Challenge> = emptyList()) {
    val lessons: List<Lesson> = modules.flatMap { it.lessons }
    private val byId = lessons.associateBy { it.id }
    fun challenge(id: Int): Challenge? = challenges.firstOrNull { it.id == id }

    /** Every question in the course, keyed by "lessonId:index". */
    val items: Map<String, QuizItem> = lessons.flatMap { l ->
        l.quiz.mapIndexed { i, q -> QuizItem(l.id, i, q) }
    }.associateBy { it.key }

    fun moduleItems(moduleId: Int): List<QuizItem> =
        module(moduleId)?.lessons?.flatMap { l -> l.quiz.mapIndexed { i, q -> QuizItem(l.id, i, q) } }.orEmpty()

    fun lesson(id: Int): Lesson? = byId[id]
    fun module(id: Int): Module? = modules.firstOrNull { it.id == id }
    fun next(id: Int): Lesson? {
        val i = lessons.indexOfFirst { it.id == id }
        return if (i >= 0 && i + 1 < lessons.size) lessons[i + 1] else null
    }
    fun previous(id: Int): Lesson? {
        val i = lessons.indexOfFirst { it.id == id }
        return if (i > 0) lessons[i - 1] else null
    }

    companion object {
        fun parse(json: String): Course {
            val root = JSONObject(json)
            val mods = root.getJSONArray("modules").objects().map { m ->
                val modId = m.getInt("id")
                val level = Level.parse(m.getString("level"))
                Module(
                    id = modId,
                    title = m.getString("title"),
                    level = level,
                    description = m.getString("description"),
                    lessons = m.getJSONArray("lessons").objects().map { l ->
                        Lesson(
                            id = l.getInt("id"),
                            moduleId = modId,
                            number = l.getInt("id"),
                            title = l.getString("title"),
                            level = Level.parse(l.optString("level", level.label)),
                            summary = l.getString("summary"),
                            body = l.getString("body"),
                            examples = l.getJSONArray("examples").objects().map { e ->
                                Example(e.optString("title"), e.getString("code"), e.optString("output"), e.optBoolean("runnable", true))
                            },
                            quiz = l.getJSONArray("quiz").objects().map { q ->
                                Question(
                                    prompt = q.getString("q"),
                                    code = q.optString("code").ifBlank { null },
                                    options = q.getJSONArray("options").strings(),
                                    answer = q.getInt("answer"),
                                    explanation = q.optString("explain"),
                                )
                            },
                        )
                    },
                )
            }
            val challenges = root.optJSONArray("challenges")?.objects().orEmpty().map { c ->
                val tests = c.getJSONArray("tests")
                Challenge(
                    id = c.getInt("id"),
                    moduleId = c.getInt("module"),
                    title = c.getString("title"),
                    prompt = c.getString("prompt"),
                    starter = c.getString("starter"),
                    testLabels = (0 until tests.length()).map { tests.getJSONArray(it).getString(0) },
                    testsJson = tests.toString(),
                    hint = c.optString("hint"),
                    solution = c.getString("solution"),
                )
            }
            return Course(mods, challenges)
        }

        private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
        private fun JSONArray.strings() = (0 until length()).map { getString(it) }
    }
}
