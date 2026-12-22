package bridgehold.audio

import com.badlogic.gdx.Gdx
import com.badlogic.gdx.utils.Disposable

/** Loads the sound files and plays them. */
class Speaker : Disposable {
    private val sounds = Sounds.names().associateWith { Gdx.audio.newSound(Gdx.files.internal("sound/$it.wav")) }

    fun play(name: String, volume: Float, pitch: Float) {
        sounds.getValue(name).play(volume, pitch, 0f)
    }

    override fun dispose() = sounds.values.forEach { it.dispose() }
}
