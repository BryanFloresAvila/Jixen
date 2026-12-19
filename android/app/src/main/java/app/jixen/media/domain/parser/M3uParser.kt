package app.jixen.media.domain.parser

import app.jixen.media.domain.model.M3uChannel

object M3uParser {
    private val LOGO_RE = Regex("""tvg-logo=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
    private val GROUP_RE = Regex("""group-title=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
    private val NAME_RE = Regex("""tvg-name=["']([^"']+)["']""", RegexOption.IGNORE_CASE)

    fun parse(content: String): List<M3uChannel> {
        if (content.isBlank()) return emptyList()
        val lines = content.split(Regex("""\r?\n"""))
        val result = ArrayList<M3uChannel>()

        var pendingName: String? = null
        var pendingLogo = ""
        var pendingGroup = "Addon"

        for (raw in lines) {
            val line = raw.trim()
            if (line.isEmpty()) continue

            when {
                line.startsWith("#EXTINF:") -> {
                    val commaIdx = line.indexOf(',')
                    val attrs = if (commaIdx > 0) line.substring(8, commaIdx) else line.substring(8)
                    var title = if (commaIdx > 0) line.substring(commaIdx + 1).trim() else ""
                    val logo = LOGO_RE.find(attrs)?.groupValues?.get(1).orEmpty()
                    val group = GROUP_RE.find(attrs)?.groupValues?.get(1)?.ifEmpty { "Addon" } ?: "Addon"
                    if (title.isEmpty()) {
                        title = NAME_RE.find(attrs)?.groupValues?.get(1).orEmpty()
                    }
                    if (title.isEmpty()) {
                        title = "Canal ${result.size + 1}"
                    }
                    pendingName = title
                    pendingLogo = logo
                    pendingGroup = group
                }

                line.startsWith("#EXTGRP:") && pendingName != null && pendingGroup == "Addon" -> {
                    val grp = line.substring(8).trim()
                    if (grp.isNotEmpty()) pendingGroup = grp
                }

                !line.startsWith("#") && pendingName != null -> {
                    val idx = result.size + 1
                    result.add(
                        M3uChannel(
                            channelCode = "m3u_$idx",
                            index = idx,
                            name = pendingName,
                            logo = pendingLogo,
                            group = pendingGroup,
                            url = line,
                        )
                    )
                    pendingName = null
                    pendingLogo = ""
                    pendingGroup = "Addon"
                }
            }
        }
        return result
    }
}
