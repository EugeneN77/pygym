package com.pygym.app.data

import org.json.JSONArray
import org.json.JSONObject

/** One renderable piece of a lesson. */
sealed interface ContentBlock {
    data class Text(val text: String) : ContentBlock
    data class Tip(val kind: String, val text: String) : ContentBlock
    /** [mode] is "run" (verified output), "noverify" (runnable, output varies) or "static" (needs packages/network). */
    data class Code(val lang: String, val code: String, val output: String, val mode: String) : ContentBlock {
        val runnable get() = lang == "python" && mode != "static"
    }
}

data class Challenge(val prompt: String, val starter: String, val solution: String, val expect: String)

data class Question(
    val text: String,
    val code: String,
    val options: List<String>,
    val answer: Int,
    val explanation: String,
)

data class Lesson(
    val id: String,
    val title: String,
    val day: Int,
    val blocks: List<ContentBlock>,
    val challenge: Challenge?,
    val quiz: List<Question>,
    val unitId: String,
) {
    /** Plain text used by search. */
    val searchText: String by lazy {
        buildString {
            append(title).append('\n')
            blocks.forEach {
                when (it) {
                    is ContentBlock.Text -> append(it.text)
                    is ContentBlock.Tip -> append(it.text)
                    is ContentBlock.Code -> append(it.code)
                }
                append('\n')
            }
        }.lowercase()
    }
}

data class CourseUnit(
    val id: String,
    val title: String,
    val summary: String,
    val days: IntRange,
    val lessons: List<Lesson>,
    val blockId: Int,
)

data class Block(
    val id: Int,
    val title: String,
    val days: IntRange,
    val videoStart: Int,
    val videoEnd: Int,
    val focus: String,
    val topics: List<String>,
    val skip: String,
    val outcome: String,
    val project: String?,
    val units: List<CourseUnit>,
) {
    val lessons: List<Lesson> get() = units.flatMap { it.lessons }
}

data class ProjectStep(
    val id: String,
    val title: String,
    val blocks: List<ContentBlock>,
    val challenge: Challenge?,
    val quiz: List<Question>,
)

data class Project(
    val id: String,
    val title: String,
    val summary: String,
    val level: String,
    val after: String,
    val steps: List<ProjectStep>,
)

class Course(
    val title: String,
    val videoId: String,
    val videoUrl: String,
    val blocks: List<Block>,
    val projects: List<Project>,
) {
    val units: List<CourseUnit> = blocks.flatMap { it.units }
    val lessons: List<Lesson> = units.flatMap { it.lessons }
    private val lessonIndex = lessons.withIndex().associate { (i, l) -> l.id to i }
    private val unitsById = units.associateBy { it.id }
    private val projectsById = projects.associateBy { it.id }

    fun lesson(id: String): Lesson? = lessonIndex[id]?.let { lessons[it] }
    fun unit(id: String): CourseUnit? = unitsById[id]
    fun block(id: Int): Block? = blocks.firstOrNull { it.id == id }
    fun project(id: String): Project? = projectsById[id]
    fun blockOf(lesson: Lesson): Block = block(unit(lesson.unitId)!!.blockId)!!

    fun previous(lesson: Lesson): Lesson? = lessonIndex[lesson.id]?.let { lessons.getOrNull(it - 1) }
    fun next(lesson: Lesson): Lesson? = lessonIndex[lesson.id]?.let { lessons.getOrNull(it + 1) }

    fun lessonsForDay(day: Int): List<Lesson> = lessons.filter { it.day == day }

    /** Video deep link at [seconds]. */
    fun videoAt(seconds: Int): String = "https://www.youtube.com/watch?v=$videoId&t=${seconds}s"

    /** Case-insensitive search: title matches rank above body matches. */
    fun search(query: String, limit: Int = 50): List<Lesson> {
        val words = query.lowercase().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.isEmpty()) return emptyList()
        return lessons.mapNotNull { l ->
            if (!words.all { it in l.searchText }) return@mapNotNull null
            val title = l.title.lowercase()
            l to words.count { it in title }
        }.sortedByDescending { it.second }.take(limit).map { it.first }
    }

    val totalQuizQuestions: Int get() = lessons.sumOf { it.quiz.size }
}

object CourseParser {
    fun parse(json: String): Course {
        val root = JSONObject(json)
        val blocks = root.getJSONArray("blocks").objects().map { b ->
            val blockId = b.getInt("id")
            Block(
                id = blockId,
                title = b.getString("title"),
                days = b.getJSONArray("days").let { it.getInt(0)..it.getInt(1) },
                videoStart = b.optInt("videoStart"),
                videoEnd = b.optInt("videoEnd"),
                focus = b.optString("focus"),
                topics = b.optJSONArray("topics").strings(),
                skip = b.optString("skip"),
                outcome = b.optString("outcome"),
                project = b.optString("project").ifBlank { null },
                units = b.getJSONArray("units").objects().map { u -> parseUnit(u, blockId) },
            )
        }
        val projects = root.optJSONArray("projects").objects().map { p ->
            val pid = p.getString("id")
            Project(
                id = pid,
                title = p.getString("title"),
                summary = p.optString("summary"),
                level = p.optString("level", "Beginner"),
                after = p.optString("after"),
                steps = p.getJSONArray("steps").objects().mapIndexed { i, s ->
                    ProjectStep(
                        id = "$pid#${i + 1}",
                        title = s.getString("title"),
                        blocks = parseBlocks(s.getJSONArray("blocks")),
                        challenge = parseChallenge(s.optJSONObject("challenge")),
                        quiz = parseQuiz(s.optJSONArray("quiz")),
                    )
                },
            )
        }
        return Course(
            title = root.optString("title", "PyGym"),
            videoId = root.optString("videoId"),
            videoUrl = root.optString("videoUrl"),
            blocks = blocks,
            projects = projects,
        )
    }

    private fun parseUnit(u: JSONObject, blockId: Int): CourseUnit {
        val unitId = u.getString("id")
        return CourseUnit(
            id = unitId,
            title = u.getString("title"),
            summary = u.optString("summary"),
            days = u.getJSONArray("days").let { it.getInt(0)..it.getInt(1) },
            blockId = blockId,
            lessons = u.getJSONArray("lessons").objects().map { l ->
                Lesson(
                    id = l.getString("id"),
                    title = l.getString("title"),
                    day = l.getInt("day"),
                    blocks = parseBlocks(l.getJSONArray("blocks")),
                    challenge = parseChallenge(l.optJSONObject("challenge")),
                    quiz = parseQuiz(l.optJSONArray("quiz")),
                    unitId = unitId,
                )
            },
        )
    }

    private fun parseBlocks(arr: JSONArray): List<ContentBlock> = arr.objects().map { b ->
        when (b.getString("type")) {
            "text" -> ContentBlock.Text(b.getString("text"))
            "tip" -> ContentBlock.Tip(b.optString("kind", "tip"), b.getString("text"))
            "code" -> ContentBlock.Code(
                lang = b.optString("lang", "python"),
                code = b.getString("code"),
                output = b.optString("output"),
                mode = b.optString("mode", "run"),
            )
            else -> ContentBlock.Text(b.optString("text"))
        }
    }

    private fun parseChallenge(c: JSONObject?): Challenge? = c?.let {
        Challenge(
            prompt = it.optString("prompt"),
            starter = it.optString("starter"),
            solution = it.optString("solution"),
            expect = it.optString("expect"),
        )
    }

    private fun parseQuiz(arr: JSONArray?): List<Question> = arr.objects().map { q ->
        Question(
            text = q.getString("q"),
            code = q.optString("code"),
            options = q.getJSONArray("options").strings(),
            answer = q.getInt("answer"),
            explanation = q.optString("explain"),
        )
    }

    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }

    private fun JSONArray?.strings(): List<String> =
        if (this == null) emptyList() else (0 until length()).map { getString(it) }
}
