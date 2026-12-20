package app.blokkies.ui.theme

import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import app.blokkies.R

/** Libre Franklin (newspaper sans) and Archivo Narrow (clue text), both OFL, bundled. */
@OptIn(ExperimentalTextApi::class)
object AppFonts {
    private fun franklin(w: Int) =
        Font(R.font.libre_franklin, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

    val franklin = FontFamily(franklin(400), franklin(600), franklin(800))
    val narrow = FontFamily(
        Font(R.font.archivo_narrow, FontWeight.W600, variationSettings = FontVariation.Settings(FontVariation.weight(600))),
    )
}
