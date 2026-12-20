package app.blokkies.ink

import app.blokkies.puzzle.normalizeWord
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.DigitalInkRecognizer
import com.google.mlkit.vision.digitalink.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.RecognitionContext
import com.google.mlkit.vision.digitalink.WritingArea
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import com.google.mlkit.vision.digitalink.Ink as MlInk

/**
 * Google ML Kit's on-device handwriting recognition. The English model (about 20 MB) covers
 * the capital letters both languages use; it downloads once. Until then, and on any error,
 * the built-in recogniser answers instead.
 */
class MlKitRecogniser(private val fallback: PointCloudRecogniser) : Recogniser {
    private val model: DigitalInkRecognitionModel? =
        DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US")?.let { DigitalInkRecognitionModel.builder(it).build() }
    private var recognizer: DigitalInkRecognizer? = null
    private val _ready = MutableStateFlow(false)
    val ready: StateFlow<Boolean> = _ready

    fun startModelDownload() {
        val m = model ?: return
        val manager = RemoteModelManager.getInstance()
        manager.isModelDownloaded(m).addOnSuccessListener { have ->
            if (have) open(m)
            else manager.download(m, DownloadConditions.Builder().build()).addOnSuccessListener { open(m) }
        }
    }

    private fun open(m: DigitalInkRecognitionModel) {
        recognizer = DigitalInkRecognition.getClient(DigitalInkRecognizerOptions.builder(m).build())
        _ready.value = true
    }

    override suspend fun recognise(strokes: List<Stroke>): List<Char> {
        val own = fallback.rank(strokes)
        val r = recognizer ?: return own
        val pts = strokes.flatten()
        if (pts.size < 2) return own
        val ink = MlInk.builder().apply {
            for (s in strokes) {
                if (s.isEmpty()) continue
                addStroke(MlInk.Stroke.builder().apply { for (p in s) addPoint(MlInk.Point.create(p.x, p.y, p.t)) }.build())
            }
        }.build()
        // A writing area the size of the letter helps it tell capitals from small letters.
        val w = (pts.maxOf { it.x } - pts.minOf { it.x }).coerceAtLeast(1f)
        val h = (pts.maxOf { it.y } - pts.minOf { it.y }).coerceAtLeast(1f)
        val context = RecognitionContext.builder().setPreContext("").setWritingArea(WritingArea(w * 1.2f, h * 1.2f)).build()
        val texts: List<String> = suspendCancellableCoroutine { cont ->
            r.recognize(ink, context)
                .addOnSuccessListener { res -> cont.resume(res.candidates.map { it.text }) }
                .addOnFailureListener { cont.resume(emptyList()) }
        }
        val fromMl = texts.mapNotNull { t -> normalizeWord(t).firstOrNull() }.distinct()
        return (fromMl + own).distinct()
    }
}
