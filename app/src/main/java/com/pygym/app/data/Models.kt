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

data class Course(val modules: List<Module>) {
    val lessons: List<Lesson> = modules.flatMap { it.lessons }
    private val byId = lessons.associateBy { it.id }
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
            return Course(mods)
        }

        private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
        private fun JSONArray.strings() = (0 until length()).map { getString(it) }
    }
}
