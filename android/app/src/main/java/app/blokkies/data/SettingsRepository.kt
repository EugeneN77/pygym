package app.blokkies.data

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import app.blokkies.puzzle.Difficulty
import app.blokkies.puzzle.Lang
import app.blokkies.puzzle.Style
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.store by preferencesDataStore(name = "settings")

/** Remembers language, style, difficulty and input choices on the device. */
class SettingsRepository(private val context: Context) {
    private object K {
        val lang = stringPreferencesKey("lang")
        val style = stringPreferencesKey("style")
        val difficulty = stringPreferencesKey("difficulty")
        val finger = booleanPreferencesKey("finger")
        val keyboard = booleanPreferencesKey("keyboard")
        val penSeen = booleanPreferencesKey("penSeen")
    }

    val settings: Flow<Settings> = context.store.data.map(::read)

    suspend fun current(): Settings = settings.first()

    suspend fun update(f: (Settings) -> Settings) {
        context.store.edit { prefs ->
            val s = f(read(prefs))
            if (s.lang != null) prefs[K.lang] = s.lang.code else prefs.remove(K.lang)
            if (s.style != null) prefs[K.style] = s.style.code else prefs.remove(K.style)
            prefs[K.difficulty] = s.difficulty.code
            prefs[K.finger] = s.fingerWrites
            prefs[K.keyboard] = s.keyboardShown
            prefs[K.penSeen] = s.penSeen
        }
    }

    private fun read(p: Preferences) = Settings(
        lang = Lang.entries.firstOrNull { it.code == p[K.lang] },
        style = Style.entries.firstOrNull { it.code == p[K.style] },
        difficulty = Difficulty.entries.firstOrNull { it.code == p[K.difficulty] } ?: Difficulty.MEDIUM,
        fingerWrites = p[K.finger] ?: false,
        keyboardShown = p[K.keyboard] ?: true,
        penSeen = p[K.penSeen] ?: false,
    )
}
