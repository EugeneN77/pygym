package app.blokkies.data

import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import java.io.File

/** The most recent endless puzzles, newest first, for the Continue list. */
class RecentStore(private val file: File, private val max: Int = 12) {
    private val ser = ListSerializer(String.serializer())

    fun list(): List<String> = try {
        if (file.exists()) Json.decodeFromString(ser, file.readText()) else emptyList()
    } catch (e: Exception) {
        emptyList()
    }

    @Synchronized
    fun push(key: String) {
        val next = (listOf(key) + list().filter { it != key }).take(max)
        file.parentFile?.mkdirs()
        file.writeText(Json.encodeToString(ser, next))
    }
}
