package com.example.ironlotus

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.util.zip.CRC32
import java.util.zip.DeflaterOutputStream

/** Minimal RGB PNG writer for test screenshots. */
object Png {
    fun write(pix: Pix, file: File, scale: Int) {
        val w = pix.w * scale
        val h = pix.h * scale
        val raw = ByteArrayOutputStream()
        DeflaterOutputStream(raw).use { z ->
            val row = ByteArray(1 + w * 3)
            for (y in 0 until h) {
                row[0] = 0
                for (x in 0 until w) {
                    val c = pix[x / scale, y / scale]
                    row[1 + x * 3] = (c shr 16).toByte()
                    row[2 + x * 3] = (c shr 8).toByte()
                    row[3 + x * 3] = c.toByte()
                }
                z.write(row)
            }
        }
        DataOutputStream(file.outputStream().buffered()).use { out ->
            out.write(byteArrayOf(0x89.toByte(), 'P'.code.toByte(), 'N'.code.toByte(), 'G'.code.toByte(), 13, 10, 26, 10))
            val hdr = ByteArrayOutputStream()
            DataOutputStream(hdr).apply { writeInt(w); writeInt(h); write(byteArrayOf(8, 2, 0, 0, 0)) }
            chunk(out, "IHDR", hdr.toByteArray())
            chunk(out, "IDAT", raw.toByteArray())
            chunk(out, "IEND", ByteArray(0))
        }
    }

    private fun chunk(out: DataOutputStream, type: String, data: ByteArray) {
        out.writeInt(data.size)
        val t = type.toByteArray()
        out.write(t)
        out.write(data)
        val crc = CRC32()
        crc.update(t)
        crc.update(data)
        out.writeInt(crc.value.toInt())
    }
}
