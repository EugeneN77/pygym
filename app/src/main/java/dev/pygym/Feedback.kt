package dev.pygym

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp

enum class Verdict { Idle, Running, Stale, Passed, Wrong, Error, Ran }

fun verdictOf(s: Session): Verdict {
    val r = s.report
    return when {
        s.running -> Verdict.Running
        r == null -> Verdict.Idle
        s.stale -> Verdict.Stale
        r.status != RunStatus.Ok || r.problem != null -> Verdict.Error
        !s.isLesson -> Verdict.Ran
        r.passed(s.lesson) -> Verdict.Passed
        else -> Verdict.Wrong
    }
}

/** Header showing the run's state; the colored dot doubles as a status for screen readers. */
@Composable
fun VerdictBar(s: Session, onNext: () -> Unit) {
    val colors = LocalCodeColors.current
    val v = verdictOf(s)
    val (color, text) = when (v) {
        Verdict.Idle -> MaterialTheme.colorScheme.onSurfaceVariant to tr("Press Run to check your code", "Pulsa Ejecutar para comprobar tu código")
        Verdict.Running -> MaterialTheme.colorScheme.tertiary to tr("Running…", "Ejecutando…")
        Verdict.Stale -> MaterialTheme.colorScheme.onSurfaceVariant to tr("Edited — result is out of date", "Editado: el resultado no está al día")
        Verdict.Passed -> colors.success to tr("Correct! Output matches", "¡Correcto! La salida coincide")
        Verdict.Wrong -> colors.warning to tr("Not yet — output differs", "Todavía no: la salida es distinta")
        Verdict.Error -> MaterialTheme.colorScheme.error to when (s.report?.status) {
            RunStatus.Timeout -> tr("Stopped: took longer than 5 seconds", "Detenido: tardó más de 5 segundos")
            RunStatus.Stopped -> tr("Stopped", "Detenido")
            RunStatus.Crash -> tr("The interpreter could not run this", "El intérprete no pudo ejecutarlo")
            else -> s.report?.problem?.type ?: tr("Error", "Error")
        }
        Verdict.Ran -> colors.success to tr("Finished", "Terminado")
    }
    Row(
        Modifier.fillMaxWidth().background(color.copy(alpha = 0.12f)).padding(horizontal = 14.dp, vertical = 10.dp)
            .testTag("verdict"),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        when (v) {
            Verdict.Running -> CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
            Verdict.Passed, Verdict.Ran -> Icon(Icons.Default.CheckCircle, null, tint = color, modifier = Modifier.size(18.dp))
            Verdict.Error, Verdict.Wrong -> Icon(Icons.Default.Warning, null, tint = color, modifier = Modifier.size(18.dp))
            else -> Dot(color)
        }
        Spacer(Modifier.width(10.dp))
        Text(text, color = color, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
        if (v == Verdict.Passed) {
            TextButton(onClick = onNext) { Text(tr("Next", "Siguiente")) }
        }
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun FeedbackPanel(model: GymModel, s: Session, modifier: Modifier = Modifier) {
    Column(modifier.background(MaterialTheme.colorScheme.surfaceContainerLow)) {
        VerdictBar(s) { model.nextLesson() }
        val tabs = buildList {
            add(FeedbackTab.Output); add(FeedbackTab.Variables); add(FeedbackTab.Steps)
            if (!s.isLesson) add(FeedbackTab.Input)
        }
        PrimaryScrollableTabRow(selectedTabIndex = tabs.indexOf(s.tab).coerceAtLeast(0), edgePadding = 8.dp) {
            tabs.forEach { t ->
                Tab(selected = s.tab == t, onClick = { s.tab = t }, text = {
                    Text(when (t) {
                        FeedbackTab.Output -> tr("Output", "Salida")
                        FeedbackTab.Variables -> tr("Variables", "Variables")
                        FeedbackTab.Steps -> tr("Steps", "Pasos")
                        FeedbackTab.Input -> tr("Input", "Entrada")
                    })
                })
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            when (s.tab) {
                FeedbackTab.Output -> OutputTab(model, s)
                FeedbackTab.Variables -> VariablesTab(s)
                FeedbackTab.Steps -> StepsTab(s)
                FeedbackTab.Input -> InputTab(model, s)
            }
        }
    }
}

@Composable
private fun Console(label: String, text: String, modifier: Modifier = Modifier, highlightLine: Int? = null) {
    val colors = LocalCodeColors.current
    Column(modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.size(4.dp))
        SelectionContainer {
            Text(
                buildAnnotatedString {
                    val lines = text.trimEnd('\n').split('\n')
                    lines.forEachIndexed { i, line ->
                        if (i + 1 == highlightLine) withStyle(SpanStyle(background = colors.errorLine)) { append(line.ifEmpty { " " }) }
                        else append(line)
                        if (i < lines.lastIndex) append('\n')
                    }
                    if (text.isEmpty()) withStyle(SpanStyle(color = colors.comment)) { append("(no output)") }
                },
                style = CodeStyle.copy(color = colors.text),
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(colors.background)
                    .horizontalScroll(rememberScrollState()).padding(10.dp),
            )
        }
    }
}

@Composable
private fun OutputTab(model: GymModel, s: Session) {
    val r = s.report
    val lesson = s.lesson
    val es = LocalSpanish.current
    if (r == null) {
        if (lesson != null) Console(tr("Target output", "Salida esperada"), lesson.expected)
        Text(tr("Run your code to compare it with the target. Ctrl+Enter also runs.",
            "Ejecuta tu código para compararlo con el objetivo. Ctrl+Intro también ejecuta."),
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    when (r.status) {
        RunStatus.Timeout -> Advice(tr("Your program ran for more than 5 seconds. Look for a loop whose condition never becomes false.",
            "Tu programa se ejecutó más de 5 segundos. Busca un bucle cuya condición nunca sea falsa."))
        RunStatus.Crash -> Advice(r.message ?: tr("Unknown problem", "Problema desconocido"))
        else -> {}
    }
    r.problem?.let { p -> ErrorCard(p, es) { model.jumpTo(p.file, p.line) } }
    val diff = if (lesson != null && r.problem == null && r.status == RunStatus.Ok) firstDifference(lesson.expected, r.output) else null
    Console(tr("Your output", "Tu salida"), r.output, highlightLine = diff?.line)
    if (lesson != null) {
        Console(tr("Target output", "Salida esperada"), lesson.expected, highlightLine = diff?.line)
        if (diff != null) {
            Advice(tr(
                "First difference at line ${diff.line}, column ${diff.column}: expected “${diff.expectedLine}”, got “${diff.actualLine}”.",
                "Primera diferencia en la línea ${diff.line}, columna ${diff.column}: se esperaba «${diff.expectedLine}» y se obtuvo «${diff.actualLine}».",
            ))
        }
        r.failedCheck?.let { fc ->
            Panel {
                Text(tr("Extra test failed", "Falló una prueba adicional"), style = MaterialTheme.typography.titleSmall,
                    color = LocalCodeColors.current.warning)
                Text(tr("Your code matches the sample, but not this input. Avoid hard-coding the answer.",
                    "Tu código coincide con el ejemplo, pero no con esta entrada. Evita escribir la respuesta a mano."),
                    style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.size(8.dp))
                Console(tr("Input", "Entrada"), fc.input)
                Spacer(Modifier.size(6.dp))
                Console(tr("Expected", "Esperado"), fc.expected)
                Spacer(Modifier.size(6.dp))
                Console(tr("Got", "Obtenido"), fc.output)
                fc.error?.let { Spacer(Modifier.size(6.dp)); ErrorCard(it, es) { model.jumpTo(it.file, it.line) } }
            }
        }
        if (r.passed(lesson) && r.checksTotal > 0) {
            Text(tr("Sample and ${r.checksPassed} extra test passed.", "El ejemplo y ${r.checksPassed} prueba adicional superados."),
                color = LocalCodeColors.current.success, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun Advice(text: String) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
}

@Composable
fun ErrorCard(p: Problem, es: Boolean, onJump: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(colors.errorContainer).padding(12.dp)
            .testTag("error-card"),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(buildAnnotatedString {
            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(p.type) }
            if (p.message.isNotEmpty()) append(": " + p.message)
        }, color = colors.onErrorContainer, style = MaterialTheme.typography.bodyMedium)
        Text(explain(p, es), color = colors.onErrorContainer, style = MaterialTheme.typography.bodyMedium)
        if (p.line != null) {
            TextButton(onClick = onJump, contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
                Text(tr("Go to ${p.file ?: "main.py"}, line ${p.line}", "Ir a ${p.file ?: "main.py"}, línea ${p.line}"))
            }
        }
        if (p.traceback.isNotBlank()) {
            Text(p.traceback, style = CodeStyle.copy(color = colors.onErrorContainer.copy(alpha = 0.8f)),
                modifier = Modifier.horizontalScroll(rememberScrollState()))
        }
    }
}

@Composable
fun VariableTable(values: Map<String, String>) {
    val colors = LocalCodeColors.current
    if (values.isEmpty()) {
        Text(tr("No variables to show.", "No hay variables que mostrar."), color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(colors.background).padding(10.dp)) {
        values.forEach { (k, v) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                Text(k, style = CodeStyle.copy(color = colors.builtin), modifier = Modifier.weight(0.38f))
                Text(v, style = CodeStyle.copy(color = colors.text), modifier = Modifier.weight(0.62f))
            }
        }
    }
}

@Composable
private fun VariablesTab(s: Session) {
    val r = s.report
    if (r == null) {
        Text(tr("Run the code to see final values, or the values where an error happened.",
            "Ejecuta el código para ver los valores finales o los valores donde ocurrió un error."),
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    Text(if (r.problem != null) tr("Values in the frame that raised the error", "Valores en el marco que lanzó el error")
    else tr("Final values (sample input)", "Valores finales (entrada de ejemplo)"),
        style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    VariableTable(r.variables)
}

@Composable
private fun StepsTab(s: Session) {
    val steps = s.report?.steps.orEmpty()
    if (steps.isEmpty()) {
        Text(tr("Press Debug to record each line as it runs, then move through the steps here.",
            "Pulsa Depurar para registrar cada línea al ejecutarse y recórrelas aquí."),
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    val i = s.step.coerceIn(0, steps.lastIndex)
    val step = steps[i]
    Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { s.step = (i - 1).coerceAtLeast(0); s.file = if (steps[s.step].file == "utils.py") 1 else 0 }, enabled = i > 0) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, tr("Previous step", "Paso anterior"))
        }
        Text(tr("Step ${i + 1} of ${steps.size}", "Paso ${i + 1} de ${steps.size}"), modifier = Modifier.weight(1f).testTag("step-label"))
        IconButton(onClick = { s.step = (i + 1).coerceAtMost(steps.lastIndex); s.file = if (steps[s.step].file == "utils.py") 1 else 0 },
            enabled = i < steps.lastIndex) {
            Icon(Icons.AutoMirrored.Filled.ArrowForward, tr("Next step", "Paso siguiente"))
        }
    }
    if (steps.size > 1) {
        Slider(value = i.toFloat(), onValueChange = {
            s.step = it.toInt()
            s.file = if (steps[s.step].file == "utils.py") 1 else 0
        }, valueRange = 0f..steps.lastIndex.toFloat(), steps = (steps.size - 2).coerceAtLeast(0))
    }
    val where = if (step.after) tr("returning from", "volviendo de") else tr("about to run", "a punto de ejecutar")
    Text("${step.file}:${step.line} · ${step.scope} · $where", style = CodeStyle,
        color = MaterialTheme.colorScheme.primary)
    VariableTable(step.variables)
    if (s.report?.truncated == true) {
        Text(tr("Recording stopped after 120 steps.", "La grabación se detuvo tras 120 pasos."),
            style = MaterialTheme.typography.bodySmall, color = LocalCodeColors.current.warning)
    }
}

@Composable
private fun InputTab(model: GymModel, s: Session) {
    Text(tr("Standard input. Each input() call reads one line.", "Entrada estándar. Cada llamada a input() lee una línea."),
        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    OutlinedTextField(
        value = s.input, onValueChange = model::editInput,
        textStyle = CodeStyle.copy(color = MaterialTheme.colorScheme.onSurface),
        modifier = Modifier.fillMaxWidth().testTag("stdin"), minLines = 3,
    )
    Text("${s.input.length} / ${GymModel.MAX_INPUT}", style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant)
    s.report?.takeIf { !s.stale || s.running }?.let {
        Console(tr("Output", "Salida"), it.output)
    }
    Button(onClick = { model.run(false) }) { Text(tr("Run with this input", "Ejecutar con esta entrada")) }
}
