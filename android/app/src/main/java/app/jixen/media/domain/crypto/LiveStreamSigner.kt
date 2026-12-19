package app.jixen.media.domain.crypto

/**
 * Exact Kotlin port of the custom MD5-variant live stream signer (`signO3`)
 * used in service/provider.js (non-standard round-1 message schedule + salt).
 */
object LiveStreamSigner {
    private val LIVE_K: UIntArray = uintArrayOf(
        3614090360u, 3905402710u, 606105819u, 3250441966u,
        4118548399u, 1200080426u, 2821735955u, 4249261313u,
        1770035416u, 2336552879u, 4294925233u, 2304563134u,
        1804603682u, 4254626195u, 2792965006u, 1236535329u,
        4129170786u, 3225465664u, 643717713u, 3921069994u,
        3593408605u, 38016083u, 3634488961u, 3889429448u,
        568446438u, 3275163606u, 4107603335u, 1163531501u,
        2850285829u, 4243563512u, 1735328473u, 2368359562u,
        4294588738u, 2272392833u, 1839030562u, 4259657740u,
        2763975236u, 1272893353u, 4139469664u, 3200236656u,
        681279174u, 3936430074u, 3564056709u, 76029189u,
        3654602809u, 3871185381u, 530742520u, 3299628645u,
        4096336452u, 1126891415u, 2878612391u, 4237533241u,
        1700485571u, 2399980690u, 4293706877u, 2240044497u,
        1873313359u, 4264355552u, 2734768916u, 1309151649u,
        4149444226u, 3174756917u, 765973179u, 3951481745u,
    )

    private val LIVE_S: IntArray = intArrayOf(
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    )

    private val LIVE_ROUND1: IntArray = intArrayOf(
        10, 11, 12, 13, 14, 15, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5,
    )

    private val LIVE_G: IntArray = IntArray(64) { i ->
        when {
            i < 16 -> LIVE_ROUND1[i]
            i < 32 -> (5 * i + 1) % 16
            i < 48 -> (3 * i + 5) % 16
            else -> (7 * i) % 16
        }
    }

    private val LIVE_SALT: ByteArray = byteArrayOf(
        115, 97, 108, 116, 51, 51, 51, 51, 61, 52,
        152.toByte(), 13, 10, 21, 50, 201.toByte(),
        195.toByte(), 130.toByte(), 23, 8, 192.toByte(),
    )

    fun signO3(token: String, startMoment: Long): String {
        val prefix = "token=$token&sign2_method=sign_o3&instance=0&start_moment=$startMoment"
            .toByteArray(Charsets.UTF_8)
        val input = ByteArray(prefix.size + LIVE_SALT.size)
        prefix.copyInto(input, 0)
        LIVE_SALT.copyInto(input, prefix.size)
        return liveDigestHex(input)
    }

    private fun rotl(value: UInt, shift: Int): UInt =
        (value shl shift) or (value shr (32 - shift))

    private fun compress(state: UIntArray, block: ByteArray, offset: Int) {
        val words = UIntArray(16) { i ->
            val p = offset + 4 * i
            (block[p].toUInt() and 0xFFu) or
                ((block[p + 1].toUInt() and 0xFFu) shl 8) or
                ((block[p + 2].toUInt() and 0xFFu) shl 16) or
                ((block[p + 3].toUInt() and 0xFFu) shl 24)
        }

        var a = state[0]
        var b = state[1]
        var c = state[2]
        var d = state[3]

        for (i in 0 until 64) {
            val f = when {
                i < 16 -> (b and c) or (b.inv() and d)
                i < 32 -> (d and b) or (d.inv() and c)
                i < 48 -> b xor c xor d
                else -> c xor (b or d.inv())
            }
            val sum = f + a + LIVE_K[i] + words[LIVE_G[i]]
            val oldD = d
            d = c
            c = b
            b += rotl(sum, LIVE_S[i])
            a = oldD
        }

        state[0] += a
        state[1] += b
        state[2] += c
        state[3] += d
    }

    private fun liveDigestHex(data: ByteArray): String {
        val state = uintArrayOf(
            1732584193u,
            4023233417u,
            2562383102u,
            271733878u,
        )
        val len = data.size
        val padLen = (56 - (len + 1) % 64 + 64) % 64
        val padded = ByteArray(len + 1 + padLen + 8)
        data.copyInto(padded, 0)
        padded[len] = 0x80.toByte()

        val bitLenLow = ((len % 536870912) * 8).toUInt()
        val bitLenHigh = (len / 536870912).toUInt()
        val tail = len + 1 + padLen
        for (i in 0 until 4) {
            padded[tail + i] = ((bitLenLow shr (8 * i)) and 0xFFu).toByte()
            padded[tail + 4 + i] = ((bitLenHigh shr (8 * i)) and 0xFFu).toByte()
        }

        var off = 0
        while (off < padded.size) {
            compress(state, padded, off)
            off += 64
        }

        val hex = StringBuilder(32)
        for (w in state) {
            for (b in 0 until 4) {
                val byteVal = ((w shr (8 * b)) and 0xFFu).toInt()
                if (byteVal < 16) hex.append('0')
                hex.append(byteVal.toString(16))
            }
        }
        return hex.toString()
    }
}
