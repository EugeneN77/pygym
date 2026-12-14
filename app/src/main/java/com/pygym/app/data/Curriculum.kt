package com.pygym.app.data

import android.content.Context
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class Curriculum(
    val version: Int,
    val videoUrl: String,
    val blocks: List<Block>,
    val days: List<Day>,
) {
    fun day(number: Int): Day? = days.getOrNull(number - 1)?.takeIf { it.day == number }
        ?: days.firstOrNull { it.day == number }

    fun block(id: Int): Block = blocks.first { it.id == id }
}

@Serializable
data class Block(
    val id: Int,
    val title: String,
    val days: List<Int>,
    val videoTime: String,
    val videoStart: Int,
    val focus: String,
    val topics: List<String>,
    val skip: String = "",
    val project: String = "",
    val outcome: String,
) {
    val firstDay get() = days[0]
    val lastDay get() = days[1]
    val range get() = firstDay..lastDay
}

@Serializable
data class Day(
    val day: Int,
    val block: Int,
    val title: String,
    val summary: String,
    val minutes: Int = 30,
    val learn: String,
    val examples: List<Example>,
    val keyPoints: List<String>,
    val quiz: List<QuizQuestion>,
    val task: PracticeTask,
)

@Serializable
data class Example(
    val title: String,
    val code: String,
    val runnable: Boolean,
    val stdin: String = "",
    val output: String = "",
)

@Serializable
data class QuizQuestion(
    val q: String,
    val options: List<String>,
    val answer: Int,
    val explain: String,
)

@Serializable
data class PracticeTask(
    val prompt: String,
    val starter: String,
    val solution: String,
    val check: String = "",
    val hint: String = "",
    val stdin: String = "",
)

@Serializable
data class RunResult(
    val output: String = "",
    val error: String? = null,
    val passed: Boolean? = null,
    @SerialName("check_message") val checkMessage: String = "",
    val seconds: Double = 0.0,
)

val AppJson = Json { ignoreUnknownKeys = true }

object CurriculumLoader {
    fun load(context: Context): Curriculum =
        context.assets.open("curriculum.json").bufferedReader().use {
            AppJson.decodeFromString(Curriculum.serializer(), it.readText())
        }
}
