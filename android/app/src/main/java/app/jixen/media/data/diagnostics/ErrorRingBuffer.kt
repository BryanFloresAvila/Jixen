package app.jixen.media.data.diagnostics

import app.jixen.media.domain.model.ErrorEntry

class ErrorRingBuffer(private val maxSize: Int = MAX_ENTRIES) {
    private val entries = ArrayDeque<ErrorEntry>(maxSize)

    fun record(source: String, error: Throwable?) {
        val msg = error?.message?.takeIf { it.isNotBlank() }
            ?: error?.javaClass?.simpleName
            ?: return
        record(source, msg)
    }

    fun record(source: String, message: String?) {
        val redacted = redact(message.orEmpty()).take(MAX_MSG_LENGTH)
        if (redacted.isEmpty()) return
        val entry = ErrorEntry(
            at = System.currentTimeMillis(),
            src = source.ifBlank { "service" }.take(MAX_SRC_LENGTH),
            msg = redacted,
        )
        synchronized(entries) {
            entries.addLast(entry)
            while (entries.size > maxSize) {
                entries.removeFirst()
            }
        }
    }

    fun list(): List<ErrorEntry> = synchronized(entries) {
        entries.toList()
    }

    fun clear() = synchronized(entries) {
        entries.clear()
    }

    companion object {
        const val MAX_ENTRIES = 50
        private const val MAX_SRC_LENGTH = 40
        private const val MAX_MSG_LENGTH = 240

        private val KV_SECRET_RE = Regex(
            """((?:token|userToken|password|pass|auth|authorization|cookie|key)=)[^&\s"'`;,)]+""",
            RegexOption.IGNORE_CASE,
        )
        private val BEARER_RE = Regex(
            """(Bearer\s+)[A-Za-z0-9._\-]+""",
            RegexOption.IGNORE_CASE,
        )

        fun redact(raw: String): String {
            val step1 = KV_SECRET_RE.replace(raw) { m -> "${m.groupValues[1]}[redacted]" }
            return BEARER_RE.replace(step1) { m -> "${m.groupValues[1]}[redacted]" }
        }
    }
}
