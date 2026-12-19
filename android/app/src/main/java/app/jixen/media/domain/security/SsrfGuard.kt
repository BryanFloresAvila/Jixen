package app.jixen.media.domain.security

object SsrfGuard {
    private val LOCAL_SUFFIX_RE = Regex("""\.(local|internal|localhost)$""")
    private val IPV6_ULA_RE = Regex("""^f[cd][0-9a-f]{2}:""")
    private val IPV6_LINK_LOCAL_RE = Regex("""^fe[89ab][0-9a-f]:""")
    private val IPV4_MAPPED_DOTTED_RE = Regex("""^::ffff:(\d+\.\d+\.\d+\.\d+)$""")
    private val IPV4_MAPPED_HEX_RE = Regex("""^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$""")
    private val IPV4_RE = Regex("""^(\d+)\.(\d+)\.(\d+)\.(\d+)$""")

    fun isPrivateHostOrIp(host: String?): Boolean {
        if (host.isNullOrBlank()) return true
        val s = host.trim().lowercase().removePrefix("[").removeSuffix("]")
        if (s.isEmpty() || s == "localhost" || LOCAL_SUFFIX_RE.containsMatchIn(s)) {
            return true
        }

        if (s.contains(':')) {
            if (s == "::1" || s == "::" ||
                IPV6_ULA_RE.containsMatchIn(s) ||
                IPV6_LINK_LOCAL_RE.containsMatchIn(s)
            ) {
                return true
            }
            IPV4_MAPPED_DOTTED_RE.matchEntire(s)?.let { m ->
                return isPrivateHostOrIp(m.groupValues[1])
            }
            IPV4_MAPPED_HEX_RE.matchEntire(s)?.let { m ->
                val hi = m.groupValues[1].toInt(16)
                val lo = m.groupValues[2].toInt(16)
                val dotted = "${(hi shr 8) and 255}.${hi and 255}.${(lo shr 8) and 255}.${lo and 255}"
                return isPrivateHostOrIp(dotted)
            }
            return false
        }

        IPV4_RE.matchEntire(s)?.let { m ->
            val a = m.groupValues[1].toInt()
            val b = m.groupValues[2].toInt()
            val c = m.groupValues[3].toInt()
            val d = m.groupValues[4].toInt()
            if (a > 255 || b > 255 || c > 255 || d > 255) return true
            return a == 0 ||
                a == 10 ||
                a == 127 ||
                a >= 224 ||
                (a == 100 && b in 64..127) ||
                (a == 169 && b == 254) ||
                (a == 172 && b in 16..31) ||
                (a == 192 && b == 168)
        }
        return false
    }
}
