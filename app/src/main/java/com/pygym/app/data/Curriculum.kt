package com.pygym.app.data

import org.json.JSONArray
import org.json.JSONObject

data class Curriculum(
    val title: String,
    val videoId: String,
    val videoUrl: String,
    val blocks: List<Block>,
) {
    val lessons: List<Lesson> get() = blocks.flatMap { it.lessons }
    fun lesson(id: String): Lesson? = lessons.firstOrNull { it.id == id }
    fun block(id: Int): Block? = blocks.firstOrNull { it.id == id }
    fun blockOf(lesson: Lesson): Block = blocks.first { b -> b.lessons.any { it.id == lesson.id } }

    /** YouTube link that starts at [seconds]. */
    fun videoAt(seconds: Int): String = "https://youtu.be/$videoId?t=$seconds"
}

data class Block(
    val id: Int,
    val title: String,
    val startDay: Int,
    val endDay: Int,
    val videoStart: Int,
    val videoEnd: Int,
    val focus: String,
    val topics: List<String>,
    val skip: String,
    val outcome: String,
    val project: String?,
    val lessons: List<Lesson>,
)

data class Lesson(
    val id: String,
    val startDay: Int,
    val endDay: Int,
    val title: String,
    val goal: String,
    val sections: List<Section>,
    val examples: List<Example>,
    val keyPoints: List<String>,
    val exercise: Exercise,
    val quiz: List<Question>,
) {
    val daysLabel: String get() = "Days $startDay–$endDay"
}

data class Section(val heading: String, val body: String)
data class Example(val title: String, val code: String, val output: String, val verified: Boolean)
data class Exercise(val prompt: String, val hint: String, val solution: String)
data class Question(
    val text: String,
    val code: String,
    val options: List<String>,
    val answer: Int,
    val explanation: String,
)

object CurriculumParser {
    fun parse(json: String): Curriculum {
        val root = JSONObject(json)
        return Curriculum(
            title = root.getString("title"),
            videoId = root.getString("videoId"),
            videoUrl = root.getString("videoUrl"),
            blocks = root.getJSONArray("blocks").objects().map(::block),
        )
    }

    private fun block(o: JSONObject): Block {
        val days = o.getJSONArray("days")
        return Block(
            id = o.getInt("id"),
            title = o.getString("title"),
            startDay = days.getInt(0),
            endDay = days.getInt(1),
            videoStart = o.getInt("videoStart"),
            videoEnd = o.getInt("videoEnd"),
            focus = o.getString("focus"),
            topics = o.getJSONArray("topics").strings(),
            skip = o.getString("skip"),
            outcome = o.getString("outcome"),
            project = o.optString("project").ifBlank { null },
            lessons = o.getJSONArray("lessons").objects().map(::lesson),
        )
    }

    private fun lesson(o: JSONObject): Lesson {
        val days = o.getJSONArray("days")
        val ex = o.getJSONObject("exercise")
        return Lesson(
            id = o.getString("id"),
            startDay = days.getInt(0),
            endDay = days.getInt(1),
            title = o.getString("title"),
            goal = o.getString("goal"),
            sections = o.getJSONArray("sections").objects().map { Section(it.getString("heading"), it.getString("body")) },
            examples = o.getJSONArray("examples").objects().map {
                Example(it.getString("title"), it.getString("code"), it.getString("output"), it.getBoolean("run"))
            },
            keyPoints = o.getJSONArray("keyPoints").strings(),
            exercise = Exercise(ex.getString("prompt"), ex.getString("hint"), ex.getString("solution")),
            quiz = o.getJSONArray("quiz").objects().map {
                Question(
                    text = it.getString("q"),
                    code = it.optString("code"),
                    options = it.getJSONArray("options").strings(),
                    answer = it.getInt("answer"),
                    explanation = it.getString("explain"),
                )
            },
        )
    }

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
    private fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }
}
