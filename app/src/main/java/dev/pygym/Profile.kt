package dev.pygym

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

@Composable
fun WelcomeScreen(model: GymModel) {
    val c = model.config
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp).testTag("welcome"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.widthIn(max = 560.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Landscape(0.15f, Modifier.fillMaxWidth().height(200.dp).clip(RoundedCornerShape(24.dp)))
            Text(tr("Welcome to PyGym", "Te damos la bienvenida a PyGym"), style = MaterialTheme.typography.headlineMedium,
                modifier = Modifier.semantics { heading() })
            Text(tr("Learn Python by doing: short exercises, a real interpreter on your phone and instant feedback. Everything works offline.",
                "Aprende Python practicando: ejercicios cortos, un intérprete real en tu móvil y respuesta inmediata. Todo funciona sin conexión."),
                style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            SectionTitle(tr("Language", "Idioma"))
            ChoiceRow(listOf(false, true), c.spanish, label = { if (it) "Español" else "English" }) { v ->
                model.updateConfig { it.copy(spanish = v) }
            }
            SectionTitle(tr("Theme", "Tema"))
            ThemeChoice(model)
            SectionTitle(tr("Daily goal", "Objetivo diario"))
            GoalChoice(model)
            Spacer(Modifier.height(8.dp))
            Button(onClick = model::finishOnboarding, modifier = Modifier.fillMaxWidth().height(52.dp).testTag("start")) {
                Text(tr("Start learning", "Empezar"))
            }
        }
    }
}

@Composable
private fun ThemeChoice(model: GymModel) {
    ChoiceRow(listOf(ThemeMode.Dark, ThemeMode.Light, ThemeMode.System), model.config.theme, label = {
        when (it) {
            ThemeMode.Dark -> tr("Dark", "Oscuro")
            ThemeMode.Light -> tr("Light", "Claro")
            ThemeMode.System -> tr("System", "Sistema")
        }
    }) { v -> model.updateConfig { it.copy(theme = v) } }
}

@Composable
private fun GoalChoice(model: GymModel) {
    ChoiceRow(listOf(1, 3, 5), model.config.goal, label = { tr("$it a day", "$it al día") }) { v ->
        model.updateConfig { it.copy(goal = v) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgressScreen(model: GymModel) {
    val p = model.progress
    val course = model.course
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).testTag("progress"),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(tr("Progress", "Progreso"), style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Stat(tr("Level", "Nivel"), "${p.level}", tr("${100 - p.xp % 100} XP to next", "${100 - p.xp % 100} XP para el siguiente"))
            Stat("XP", "${p.xp}", tr("of ${course.totalXp}", "de ${course.totalXp}"), Modifier.testTag("xp"))
            Stat(tr("Streak", "Racha"), "${p.streak}", tr("best ${p.best}", "mejor ${p.best}"))
            Stat(tr("Solved", "Resueltos"), "${p.solved.size}", tr("of ${course.lessons.size}", "de ${course.lessons.size}"))
        }
        Panel(Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(progress = { (p.today.toFloat() / model.config.goal).coerceAtMost(1f) },
                        modifier = Modifier.size(56.dp), color = MaterialTheme.colorScheme.secondary, strokeWidth = 6.dp)
                    Text("${p.today}", style = MaterialTheme.typography.titleMedium)
                }
                Spacer(Modifier.width(16.dp))
                Column {
                    Text(tr("Today's goal", "Objetivo de hoy"), style = MaterialTheme.typography.titleMedium)
                    Text(tr("${p.today} of ${model.config.goal} exercises", "${p.today} de ${model.config.goal} ejercicios"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Spacer(Modifier.height(12.dp))
            Text(tr("Level ${p.level}", "Nivel ${p.level}"), style = MaterialTheme.typography.labelMedium)
            LinearProgressIndicator(progress = { p.levelProgress }, modifier = Modifier.fillMaxWidth())
        }
        SectionTitle(tr("Badges", "Insignias"))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Badge.entries.forEach { b -> BadgeTile(b, b in p.badges) }
        }
        SectionTitle(tr("Solved exercises", "Ejercicios resueltos"))
        course.topics.forEach { t ->
            val solved = t.lessons.filter { it.id in p.solved }
            if (solved.isNotEmpty()) {
                Text(t.title.text(), style = MaterialTheme.typography.labelLarge, color = difficultyColor(t.level))
                solved.forEach { l ->
                    ListItem(
                        headlineContent = { Text(l.title.text()) },
                        leadingContent = { Icon(Icons.Default.CheckCircle, null, tint = LocalCodeColors.current.success) },
                        trailingContent = { Text("+${l.xp} XP") },
                        colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.background),
                        modifier = Modifier.clip(RoundedCornerShape(12.dp)),
                    )
                }
            }
        }
        if (p.solved.isEmpty()) Text(tr("Solve your first exercise to start the list.", "Resuelve tu primer ejercicio para empezar la lista."),
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Stat(label: String, value: String, sub: String, modifier: Modifier = Modifier) {
    Panel(modifier.widthIn(min = 150.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.headlineMedium)
        Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun BadgeTile(badge: Badge, earned: Boolean) {
    val tint = if (earned) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.outline
    Panel(Modifier.width(160.dp).testTag("badge-${badge.name}")) {
        Icon(if (earned) Icons.Default.Star else Icons.Default.Lock, null, tint = tint, modifier = Modifier.size(28.dp))
        Spacer(Modifier.height(6.dp))
        Text(badge.title.text(), style = MaterialTheme.typography.titleSmall)
        Text(badge.rule.text(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(if (earned) tr("Earned", "Conseguida") else tr("Locked", "Bloqueada"), style = MaterialTheme.typography.labelSmall, color = tint)
    }
}

@Composable
fun SettingsScreen(model: GymModel, onShare: (String) -> Unit) {
    val c = model.config
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).testTag("settings"),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(tr("Settings", "Ajustes"), style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
        SectionTitle(tr("Language", "Idioma"))
        ChoiceRow(listOf(false, true), c.spanish, label = { if (it) "Español" else "English" }) { v ->
            model.updateConfig { it.copy(spanish = v) }
        }
        SectionTitle(tr("Theme", "Tema"))
        ThemeChoice(model)
        SectionTitle(tr("Daily goal", "Objetivo diario"))
        GoalChoice(model)
        SectionTitle(tr("Editor", "Editor"))
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.weight(1f)) {
                Text(tr("Check automatically", "Comprobar automáticamente"))
                Text(tr("Run your code shortly after you stop typing.", "Ejecuta tu código poco después de dejar de escribir."),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Switch(checked = c.auto, onCheckedChange = { v -> model.updateConfig { it.copy(auto = v) } },
                modifier = Modifier.testTag("auto-run"))
        }
        SectionTitle(tr("Progress", "Progreso"))
        OutlinedButton(onClick = { onShare(model.shareText()) }) {
            Icon(Icons.Default.Share, null); Spacer(Modifier.width(8.dp)); Text(tr("Share a summary", "Compartir un resumen"))
        }
        SectionTitle(tr("About", "Acerca de"))
        Text(tr(
            "PyGym 1.0 · Python 3.12 (Pyodide 0.27.7) runs on this device. Your code, drafts and progress stay in app-private storage; there is no account or sync. Uninstalling or clearing app data removes them.",
            "PyGym 1.0 · Python 3.12 (Pyodide 0.27.7) se ejecuta en este dispositivo. Tu código, borradores y progreso quedan en el almacenamiento privado de la app; no hay cuenta ni sincronización. Desinstalar o borrar los datos de la app los elimina.",
        ), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Start)
    }
}
