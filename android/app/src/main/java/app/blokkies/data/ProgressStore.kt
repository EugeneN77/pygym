package app.blokkies.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File

/**
 * One puzzle's saved state: a char per square (' ' = empty), seconds spent, solved, and how
 * much of it is filled in (0-100, at least 1 once any letter is in) for the Home screen.
 */
@Serializable
data class Progress(val entries: String, val seconds: Int, val solved: Boolean, val percent: Int = 0)

/** Keeps each puzzle's progress in its own small JSON file. */
class ProgressStore(private val dir: File) {
    private fun file(key: String) = File(dir, key.replace(':', '_') + ".json")

    fun load(key: String): Progress? = try {
        file(key).takeIf { it.exists() }?.let { Json.decodeFromString<Progress>(it.readText()) }
    } catch (e: Exception) {
        null
    }

    @Synchronized
    fun save(key: String, p: Progress) {
        dir.mkdirs()
        val tmp = File(dir, file(key).name + ".tmp")
        tmp.writeText(Json.encodeToString(p))
        if (!tmp.renameTo(file(key))) { file(key).delete(); tmp.renameTo(file(key)) }
    }
}
