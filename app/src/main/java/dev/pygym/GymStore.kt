package dev.pygym

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import androidx.core.database.sqlite.transaction
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Executors

enum class ThemeMode { System, Light, Dark }

data class Config(
    val onboarded: Boolean = false,
    val goal: Int = 3,
    val spanish: Boolean = false,
    val auto: Boolean = true,
    val theme: ThemeMode = ThemeMode.Dark,
    val lastLesson: String? = null,
)

data class Project(val id: String, val name: String)

/** Saved editor state for a lesson (keyed by lesson ID) or a project (keyed by UUID). */
data class SavedDraft(
    val id: String,
    val main: String,
    val utils: String,
    val input: String,
    val lastRun: String?,
    val changed: Boolean,
)

/**
 * Local SQLite storage, schema version 1. Every operation runs on one
 * background thread, so writes are serialized without extra locking.
 */
class GymStore(context: Context, name: String? = "gym.db") :
    SQLiteOpenHelper(context.applicationContext, name, null, VERSION) {

    private val executor = Executors.newSingleThreadExecutor { r -> Thread(r, "gym-db").apply { isDaemon = true } }
    val dispatcher = executor.asCoroutineDispatcher()

    override fun onConfigure(db: SQLiteDatabase) {
        db.setForeignKeyConstraintsEnabled(false)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE config (id INTEGER PRIMARY KEY CHECK (id = 1), onboarded INTEGER NOT NULL,
               goal INTEGER NOT NULL, spanish INTEGER NOT NULL, auto INTEGER NOT NULL,
               theme TEXT NOT NULL, lastLesson TEXT)"""
        )
        db.execSQL("CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL)")
        db.execSQL(
            """CREATE TABLE drafts (id TEXT PRIMARY KEY, main TEXT NOT NULL, utils TEXT NOT NULL,
               input TEXT NOT NULL, lastRun TEXT, changed INTEGER NOT NULL)"""
        )
        db.execSQL("CREATE TABLE wins (lesson TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (lesson, day))")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Version 1 has no migrations. Implement and test one before raising VERSION.
        throw IllegalStateException("No migration from $oldVersion to $newVersion")
    }

    private suspend fun <T> io(block: (SQLiteDatabase) -> T): T = withContext(dispatcher) { block(writableDatabase) }

    suspend fun config(): Config = io { db ->
        db.rawQuery("SELECT onboarded, goal, spanish, auto, theme, lastLesson FROM config WHERE id = 1", null).use { c ->
            if (!c.moveToFirst()) Config() else Config(
                onboarded = c.getInt(0) != 0,
                goal = c.getInt(1),
                spanish = c.getInt(2) != 0,
                auto = c.getInt(3) != 0,
                theme = ThemeMode.entries.firstOrNull { it.name == c.getString(4) } ?: ThemeMode.Dark,
                lastLesson = if (c.isNull(5)) null else c.getString(5),
            )
        }
    }

    suspend fun saveConfig(config: Config) = io { db ->
        db.insertWithOnConflict("config", null, ContentValues().apply {
            put("id", 1)
            put("onboarded", if (config.onboarded) 1 else 0)
            put("goal", config.goal)
            put("spanish", if (config.spanish) 1 else 0)
            put("auto", if (config.auto) 1 else 0)
            put("theme", config.theme.name)
            put("lastLesson", config.lastLesson)
        }, SQLiteDatabase.CONFLICT_REPLACE)
        Unit
    }

    suspend fun projects(): List<Project> = io { db ->
        db.rawQuery("SELECT id, name FROM projects ORDER BY created DESC", null).use { c ->
            buildList { while (c.moveToNext()) add(Project(c.getString(0), c.getString(1))) }
        }
    }

    suspend fun createProject(name: String, main: String, input: String): Project = io { db ->
        val project = Project(UUID.randomUUID().toString(), cleanName(name))
        db.transaction {
            db.insertOrThrow("projects", null, ContentValues().apply {
                put("id", project.id); put("name", project.name); put("created", System.currentTimeMillis())
            })
            writeDraft(db, SavedDraft(project.id, main, "", input, null, false))
        }
        project
    }

    suspend fun deleteProject(id: String) = io { db ->
        db.transaction {
            db.delete("drafts", "id = ?", arrayOf(id))
            db.delete("projects", "id = ?", arrayOf(id))
        }
    }

    suspend fun draft(id: String): SavedDraft? = io { db ->
        db.rawQuery("SELECT main, utils, input, lastRun, changed FROM drafts WHERE id = ?", arrayOf(id)).use { c ->
            if (!c.moveToFirst()) null else SavedDraft(
                id, c.getString(0), c.getString(1), c.getString(2),
                if (c.isNull(3)) null else c.getString(3), c.getInt(4) != 0,
            )
        }
    }

    /** Saves edits without touching the last report. */
    suspend fun saveEdits(id: String, main: String, utils: String, input: String) = io { db ->
        val values = ContentValues().apply {
            put("main", main); put("utils", utils); put("input", input); put("changed", 1)
        }
        if (db.update("drafts", values, "id = ?", arrayOf(id)) == 0) {
            values.put("id", id)
            db.insert("drafts", null, values)
        }
        Unit
    }

    suspend fun deleteDraft(id: String) = io { db -> db.delete("drafts", "id = ?", arrayOf(id)); Unit }

    /** One transaction: replace the draft with its report and, if the lesson passed, record the day's win. */
    suspend fun finishRun(draft: SavedDraft, win: String?, day: LocalDate) = io { db ->
        db.transaction {
            writeDraft(db, draft)
            if (win != null) {
                db.insertWithOnConflict("wins", null, ContentValues().apply {
                    put("lesson", win); put("day", day.toString())
                }, SQLiteDatabase.CONFLICT_IGNORE)
            }
        }
    }

    suspend fun wins(): List<Win> = io { db ->
        db.rawQuery("SELECT lesson, day FROM wins ORDER BY day, lesson", null).use { c ->
            buildList { while (c.moveToNext()) add(Win(c.getString(0), LocalDate.parse(c.getString(1)))) }
        }
    }

    private fun writeDraft(db: SQLiteDatabase, d: SavedDraft) {
        db.insertWithOnConflict("drafts", null, ContentValues().apply {
            put("id", d.id); put("main", d.main); put("utils", d.utils); put("input", d.input)
            put("lastRun", d.lastRun); put("changed", if (d.changed) 1 else 0)
        }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun shutdown() {
        executor.execute { close() }
        executor.shutdown()
    }

    companion object {
        const val VERSION = 1
        fun cleanName(name: String) = name.trim().ifEmpty { "Untitled" }.take(48)
    }
}
