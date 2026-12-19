package app.jixen.media.domain.security

object OriginValidator {
    private val LOCAL_HTTP_RE = Regex("""^https?://(127\.0\.0\.1|localhost)(:\d+)?$""")

    fun isAllowed(origin: String?): Boolean {
        if (origin.isNullOrBlank()) return true
        val normalized = origin.trim().lowercase()
        if (normalized == "null" || normalized.startsWith("file://")) return true
        return LOCAL_HTTP_RE.matches(normalized)
    }

    fun corsOriginHeader(origin: String?): String {
        return if (!origin.isNullOrBlank() && isAllowed(origin)) origin else "null"
    }
}
