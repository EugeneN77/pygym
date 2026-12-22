package bridgehold

/**
 * Notices when a phone can't keep up and lowers how much is drawn. It never raises it again, so
 * the picture doesn't keep changing. The rules of the game are not affected.
 */
class FrameGovernor {
    /** 0 draws everything, 3 the least. */
    var detail = 0
        private set
    private var watched = 0f
    private var slow = 0f

    fun frame(seconds: Float) {
        // Longer gaps are pauses or loading, not a slow phone.
        if (seconds > 0.25f) return
        watched += seconds
        if (seconds > SLOW_FRAME) slow += seconds
        if (watched < WINDOW) return
        if (slow > watched / 2 && detail < LEAST_DETAIL) detail++
        watched = 0f
        slow = 0f
    }

    private companion object {
        const val WINDOW = 2f
        const val SLOW_FRAME = 1 / 45f
        const val LEAST_DETAIL = 3
    }
}
