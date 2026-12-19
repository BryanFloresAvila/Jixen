package app.jixen.media.domain.crypto

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec

object PortalCipher {
    private const val TRANSFORMATION = "DESede/ECB/PKCS5Padding"
    private const val ALGORITHM = "DESede"
    private val HEX_CHARS = "0123456789abcdef".toCharArray()
    private val BASE64_CHARS =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray()
    private val BASE64_INV = IntArray(128) { -1 }.apply {
        for (i in BASE64_CHARS.indices) {
            this[BASE64_CHARS[i].code] = i
        }
        this['-'.code] = 62
        this['_'.code] = 63
    }
    private val secureRandom = SecureRandom()

    fun encryptBody(plainJson: String, keyHex: String): String {
        val keyBytes = hexToBytes(keyHex)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(keyBytes, ALGORITHM))
        val encrypted = cipher.doFinal(plainJson.toByteArray(Charsets.UTF_8))
        val base64Ascii = encodeBase64(encrypted).toByteArray(Charsets.US_ASCII)
        return bytesToHex(base64Ascii)
    }

    fun decryptBlob(hexBlob: String, keyHex: String): String {
        val base64Ascii = String(hexToBytes(hexBlob.trim()), Charsets.US_ASCII)
        val encrypted = decodeBase64(base64Ascii)
        val keyBytes = hexToBytes(keyHex)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(keyBytes, ALGORITHM))
        val plain = cipher.doFinal(encrypted)
        return String(plain, Charsets.UTF_8)
    }

    fun md5Hex(input: String): String {
        val digest = MessageDigest.getInstance("MD5").digest(input.toByteArray(Charsets.UTF_8))
        return bytesToHex(digest)
    }

    fun randomHex(byteCount: Int): String {
        val bytes = ByteArray(byteCount)
        secureRandom.nextBytes(bytes)
        return bytesToHex(bytes)
    }

    fun randomUuidV4(): String {
        val b = ByteArray(16)
        secureRandom.nextBytes(b)
        b[6] = ((b[6].toInt() and 0x0f) or 0x40).toByte()
        b[8] = ((b[8].toInt() and 0x3f) or 0x80).toByte()
        val hex = bytesToHex(b)
        return "${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}"
    }

    fun base64UrlEncode(input: String): String {
        return encodeBase64(input.toByteArray(Charsets.UTF_8))
            .replace('+', '-')
            .replace('/', '_')
            .trimEnd('=')
    }

    fun base64UrlDecode(input: String): String {
        return String(decodeBase64(input), Charsets.UTF_8)
    }

    fun bytesToHex(bytes: ByteArray): String {
        val out = CharArray(bytes.size * 2)
        for (i in bytes.indices) {
            val v = bytes[i].toInt() and 0xFF
            out[i * 2] = HEX_CHARS[v ushr 4]
            out[i * 2 + 1] = HEX_CHARS[v and 0x0F]
        }
        return String(out)
    }

    fun hexToBytes(hex: String): ByteArray {
        val clean = hex.trim()
        require(clean.length % 2 == 0) { "Hex string must have even length" }
        val out = ByteArray(clean.length / 2)
        var i = 0
        while (i < clean.length) {
            val hi = hexDigit(clean[i])
            val lo = hexDigit(clean[i + 1])
            out[i / 2] = ((hi shl 4) or lo).toByte()
            i += 2
        }
        return out
    }

    private fun hexDigit(c: Char): Int = when (c) {
        in '0'..'9' -> c - '0'
        in 'a'..'f' -> c - 'a' + 10
        in 'A'..'F' -> c - 'A' + 10
        else -> throw IllegalArgumentException("Invalid hex character: $c")
    }

    private fun encodeBase64(src: ByteArray): String {
        val out = StringBuilder(((src.size + 2) / 3) * 4)
        var i = 0
        while (i < src.size) {
            val b0 = src[i].toInt() and 0xFF
            val b1 = if (i + 1 < src.size) src[i + 1].toInt() and 0xFF else 0
            val b2 = if (i + 2 < src.size) src[i + 2].toInt() and 0xFF else 0
            val triple = (b0 shl 16) or (b1 shl 8) or b2

            out.append(BASE64_CHARS[(triple ushr 18) and 0x3F])
            out.append(BASE64_CHARS[(triple ushr 12) and 0x3F])
            out.append(if (i + 1 < src.size) BASE64_CHARS[(triple ushr 6) and 0x3F] else '=')
            out.append(if (i + 2 < src.size) BASE64_CHARS[triple and 0x3F] else '=')
            i += 3
        }
        return out.toString()
    }

    private fun decodeBase64(src: String): ByteArray {
        val values = IntArray(src.length)
        var count = 0
        for (ch in src) {
            if (ch == '=' || ch == '\r' || ch == '\n' || ch == ' ' || ch == '\t') continue
            val code = ch.code
            val v = if (code < 128) BASE64_INV[code] else -1
            if (v >= 0) values[count++] = v
        }
        val out = ByteArray((count * 6) / 8)
        var outIdx = 0
        var i = 0
        while (i < count) {
            val rem = count - i
            val v0 = values[i]
            val v1 = if (rem > 1) values[i + 1] else 0
            val v2 = if (rem > 2) values[i + 2] else 0
            val v3 = if (rem > 3) values[i + 3] else 0
            val quad = (v0 shl 18) or (v1 shl 12) or (v2 shl 6) or v3
            if (outIdx < out.size) out[outIdx++] = ((quad ushr 16) and 0xFF).toByte()
            if (outIdx < out.size) out[outIdx++] = ((quad ushr 8) and 0xFF).toByte()
            if (outIdx < out.size) out[outIdx++] = (quad and 0xFF).toByte()
            i += 4
        }
        return out
    }
}
