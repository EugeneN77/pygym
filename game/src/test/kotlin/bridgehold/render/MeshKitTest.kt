package bridgehold.render

import com.badlogic.gdx.math.Vector3
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class MeshKitTest {
    private fun ModelData.corner(index: Int, offset: Int = 0) = Vector3(
        vertices[index * MeshKit.VERTEX + offset],
        vertices[index * MeshKit.VERTEX + offset + 1],
        vertices[index * MeshKit.VERTEX + offset + 2],
    )

    @Test
    fun `every model has outward normals and no empty triangles`() {
        for ((name, model) in Models.all()) {
            assertTrue(model.triangles > 0, name)
            for (t in 0 until model.triangles) {
                val (a, b, c) = (0..2).map { model.indices[t * 3 + it].toInt() and 0xffff }
                val face = (model.corner(b).sub(model.corner(a))).crs(model.corner(c).sub(model.corner(a)))
                assertTrue(face.len() > 1e-6f, "$name triangle $t is empty")
                val normal = model.corner(a, 3).add(model.corner(b, 3)).add(model.corner(c, 3))
                if (normal.isZero) continue // Glowing parts have no normal.
                assertTrue(face.dot(normal) > 0f, "$name triangle $t faces inwards")
            }
        }
    }

    @Test
    fun `models drawn by the hundred stay light`() {
        assertTrue(Models.zombie().triangles <= 260, "zombie ${Models.zombie().triangles}")
        assertTrue(Models.farZombie().triangles <= 90, "far zombie ${Models.farZombie().triangles}")
        assertTrue(Models.soldier().triangles <= 420, "soldier ${Models.soldier().triangles}")
    }

    @Test
    fun `figures stand on the ground`() {
        for (model in listOf(Models.zombie(), Models.farZombie(), Models.soldier(), Models.boss(), Models.mech())) {
            val lowest = (0 until model.vertices.size / MeshKit.VERTEX).minOf { model.vertices[it * MeshKit.VERTEX + 1] }
            assertTrue(lowest in -0.02f..0.05f, "lowest point $lowest")
        }
    }
}
