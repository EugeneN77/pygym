package com.example.snake

enum class ControlMode {
    DPAD, TOUCH;

    companion object {
        /** Saved preference value, falling back to the D-pad for missing or unknown values. */
        fun fromPref(value: String?): ControlMode = entries.firstOrNull { it.name == value } ?: DPAD
    }
}
