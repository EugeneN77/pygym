package bridgehold.render

import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class ThinningTest {
    private val columns = 20
    private val rows = 40

    private fun drawn(detail: Int, depth: Float) = (0 until columns * rows).filter { WorldRenderer.isDrawn(it, depth, detail) }

    @Test
    fun `fast phones draw every zombie and near ones are always drawn`() {
        for (detail in 0..1) assertTrue(drawn(detail, 50f).size == columns * rows)
        for (detail in 0..3) assertTrue(drawn(detail, 10f).size == columns * rows)
    }

    @Test
    fun `thinning keeps about half and leaves no empty columns`() {
        for (detail in 2..3) {
            val left = drawn(detail, 40f)
            assertTrue(left.size in columns * rows * 4 / 10..columns * rows * 6 / 10, "${left.size} left")
            for (column in 0 until columns) {
                val inColumn = left.count { it % columns == column }
                assertTrue(inColumn in rows * 3 / 10..rows * 7 / 10, "$inColumn of $rows left in column $column")
            }
        }
    }
}
