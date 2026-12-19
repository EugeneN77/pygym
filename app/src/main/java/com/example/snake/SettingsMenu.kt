package com.example.snake

enum class MenuRow(val label: String) {
    SPEED("SPEED"), EDGES("EDGES"), VIBRATE("VIBRATE"), CONTROLS("CONTROLS")
}

/** The on-LCD settings screen: a selected row and a draft of the settings being edited. */
class SettingsMenu(initial: Settings) {
    var draft = initial
        private set
    var selected = MenuRow.SPEED
        private set

    /** Up/down move the selection (clamped); left/right change the selected value. */
    fun move(dir: Dir) {
        val rows = MenuRow.entries
        when (dir) {
            Dir.UP -> selected = rows[(selected.ordinal - 1).coerceAtLeast(0)]
            Dir.DOWN -> selected = rows[(selected.ordinal + 1).coerceAtMost(rows.size - 1)]
            Dir.LEFT -> step(selected, -1)
            Dir.RIGHT -> step(selected, +1)
        }
    }

    fun select(row: MenuRow) {
        selected = row
    }

    /** Changes [row] by [delta]; two-value rows toggle in either direction. */
    fun step(row: MenuRow, delta: Int) {
        if (delta == 0) return
        draft = when (row) {
            MenuRow.SPEED -> draft.copy(speed = (draft.speed + delta).coerceIn(1, Settings.SPEED_LEVELS))
            MenuRow.EDGES -> draft.copy(edges = if (draft.edges == Edges.WALLS) Edges.WRAP else Edges.WALLS)
            MenuRow.VIBRATE -> draft.copy(vibrate = !draft.vibrate)
            MenuRow.CONTROLS -> draft.copy(
                controls = if (draft.controls == ControlMode.DPAD) ControlMode.TOUCH else ControlMode.DPAD,
            )
        }
    }

    /** Text shown for [row]'s value; SPEED is drawn as a bar instead, so it has none. */
    fun valueText(row: MenuRow): String = when (row) {
        MenuRow.SPEED -> ""
        MenuRow.EDGES -> draft.edges.name
        MenuRow.VIBRATE -> if (draft.vibrate) "ON" else "OFF"
        MenuRow.CONTROLS -> if (draft.controls == ControlMode.DPAD) "ARROWS" else "TOUCH"
    }

    fun hint(): String = if (draft.controls == ControlMode.DPAD) "TAP OR USE D-PAD" else "TAP OR SWIPE PAD"
}
