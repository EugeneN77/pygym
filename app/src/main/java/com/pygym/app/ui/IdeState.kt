package com.pygym.app.ui

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.pygym.app.data.Course
import com.pygym.app.data.Workspace

/** A "Try it" challenge the IDE can check the output against. */
data class ChallengeRef(val id: String, val title: String, val prompt: String, val expect: String, val solution: String, val starter: String)

/** Editor state that survives switching tabs: the open file, its text and undo history. */
class IdeState(context: Context, val workspace: Workspace) {
    private val prefs = context.getSharedPreferences("ide", Context.MODE_PRIVATE)
    private val challenges = HashMap<String, ChallengeRef>()

    var path by mutableStateOf(prefs.getString(KEY_PATH, null)?.takeIf { workspace.exists(it) } ?: Workspace.DEFAULT_FILE)
        private set
    var value by mutableStateOf(TextFieldValue(workspace.read(path)))
        private set
    var revision by mutableStateOf(0)
        private set
    private var savedText = value.text
    private val undoStack = ArrayDeque<TextFieldValue>()
    private val redoStack = ArrayDeque<TextFieldValue>()

    private val originals = HashMap<String, String>()

    val challenge: ChallengeRef? get() = challenges[path]
    /** Original text of the open file if it came from a lesson (so it can be reset). */
    val original: String? get() = originals[path] ?: challenges[path]?.starter?.ifBlank { "# Write your solution here\n" }

    fun openExample(id: String, code: String) {
        val p = workspace.exampleFile(id, code)
        originals[p] = if (code.endsWith("\n")) code else code + "\n"
        open(p)
    }

    fun openChallenge(id: String, starter: String) = open(workspace.challengeFile(id, starter))
    val canUndo get() = undoStack.isNotEmpty()
    val canRedo get() = redoStack.isNotEmpty()

    fun registerChallenges(course: Course) {
        course.lessons.forEach { l ->
            l.challenge?.let { c ->
                challenges["challenges/${Workspace.safeId(l.id)}.py"] = ChallengeRef(l.id, l.title, c.prompt, c.expect, c.solution, c.starter)
            }
        }
        course.projects.forEach { p ->
            p.steps.forEach { s ->
                s.challenge?.let { c ->
                    challenges["challenges/${Workspace.safeId(s.id)}.py"] = ChallengeRef(s.id, "${p.title}: ${s.title}", c.prompt, c.expect, c.solution, c.starter)
                }
            }
        }
    }

    fun open(newPath: String) {
        save()
        path = newPath
        value = TextFieldValue(workspace.read(newPath))
        savedText = value.text
        undoStack.clear(); redoStack.clear()
        revision++
        prefs.edit().putString(KEY_PATH, newPath).apply()
    }

    fun update(newValue: TextFieldValue) {
        if (newValue.text != value.text) {
            undoStack.addLast(value)
            if (undoStack.size > MAX_UNDO) undoStack.removeFirst()
            redoStack.clear()
        }
        value = newValue
    }

    /** Inserts [text] at the cursor, replacing any selection. */
    fun insert(text: String, cursorBack: Int = 0) {
        val v = value
        val start = minOf(v.selection.start, v.selection.end)
        val end = maxOf(v.selection.start, v.selection.end)
        val newText = v.text.substring(0, start) + text + v.text.substring(end)
        update(TextFieldValue(newText, TextRange(start + text.length - cursorBack)))
    }

    fun replaceAll(text: String) = update(TextFieldValue(text, TextRange(text.length)))

    fun undo() {
        val prev = undoStack.removeLastOrNull() ?: return
        redoStack.addLast(value)
        value = prev
    }

    fun redo() {
        val next = redoStack.removeLastOrNull() ?: return
        undoStack.addLast(value)
        value = next
    }

    fun save() {
        if (value.text != savedText) {
            workspace.write(path, value.text)
            savedText = value.text
        }
    }

    fun rename(newName: String): Boolean {
        save()
        val newPath = workspace.rename(path, newName) ?: return false
        path = newPath
        prefs.edit().putString(KEY_PATH, newPath).apply()
        revision++
        return true
    }

    fun deleteCurrent() {
        workspace.delete(path)
        val fallback = workspace.list(Workspace.Group.MINE).firstOrNull()
            ?: workspace.create(Workspace.DEFAULT_FILE, "print(\"Hello!\")\n")!!
        savedText = workspace.read(fallback) // avoid re-saving the deleted file
        path = fallback
        value = TextFieldValue(savedText)
        undoStack.clear(); redoStack.clear()
        revision++
        prefs.edit().putString(KEY_PATH, fallback).apply()
    }

    companion object {
        private const val KEY_PATH = "path"
        private const val MAX_UNDO = 300

        /**
         * Applies editor conveniences to a raw edit: when a newline is typed, keep the previous line's
         * indentation and add four spaces after a line ending in ':'.
         */
        fun autoIndent(old: TextFieldValue, new: TextFieldValue): TextFieldValue {
            val cursor = new.selection.start
            if (!new.selection.collapsed || new.text.length != old.text.length + 1 || cursor == 0) return new
            if (new.text[cursor - 1] != '\n') return new
            if (new.text.removeRange(cursor - 1, cursor) != old.text) return new
            val lineStart = new.text.lastIndexOf('\n', cursor - 2) + 1
            val prevLine = new.text.substring(lineStart, cursor - 1)
            var indent = prevLine.takeWhile { it == ' ' }
            val code = prevLine.substringBefore('#').trimEnd()
            if (code.endsWith(":")) indent += "    "
            else if (code.trimStart().let { it == "return" || it.startsWith("return ") || it == "pass" || it == "break" || it == "continue" || it.startsWith("raise ") }) {
                indent = indent.dropLast(4.coerceAtMost(indent.length))
            }
            if (indent.isEmpty()) return new
            val text = new.text.substring(0, cursor) + indent + new.text.substring(cursor)
            return TextFieldValue(text, TextRange(cursor + indent.length))
        }
    }
}
