package app.jixen.media.domain.hls

import java.net.URI
import kotlin.math.ceil

class HlsSequenceState(
    val seqMap: MutableMap<String, Long> = LinkedHashMap(),
    var nextSeq: Long = 0L,
    var initialized: Boolean = false,
)

object HlsManifestRewriter {
    private val URI_ATTR_RE = Regex("""URI=("|')([^"']+)\1""")
    private val TARGET_DURATION_RE = Regex("""^#EXT-X-TARGETDURATION:\s*([\d.]+)""")

    fun resolveChildUrl(baseUrl: String, child: String): String {
        val trimmed = child.trim()
        if (trimmed.isEmpty() || trimmed.startsWith("data:")) return trimmed
        return try {
            URI(baseUrl).resolve(trimmed).toString()
        } catch (_: Throwable) {
            trimmed
        }
    }

    fun rewrite(
        manifest: String,
        baseUrl: String,
        isLive247: Boolean,
        isLive: Boolean,
        seqState: HlsSequenceState?,
        wrapChildUrl: (resolvedUrl: String) -> String,
    ): String {
        var lines = manifest.removePrefix("\uFEFF")
            .split(Regex("""\r?\n"""))
            .toMutableList()

        for (i in lines.indices) {
            val line = lines[i]
            if (line.isEmpty()) continue
            if (!line.startsWith("#")) {
                val resolved = resolveChildUrl(baseUrl, line)
                lines[i] = if (resolved.startsWith("data:")) resolved else wrapChildUrl(resolved)
            } else if (line.contains("URI=")) {
                lines[i] = URI_ATTR_RE.replace(line) { m ->
                    val quote = m.groupValues[1]
                    val raw = m.groupValues[2]
                    val resolved = resolveChildUrl(baseUrl, raw)
                    val wrapped = if (resolved.startsWith("data:")) resolved else wrapChildUrl(resolved)
                    "URI=$quote$wrapped$quote"
                }
            }
        }

        var isVod = false
        var isMaster = false
        var targetDuration = 0.0
        val extInfIndices = ArrayList<Int>()

        for (i in lines.indices) {
            val u = lines[i]
            if (u.startsWith("#EXT-X-PLAYLIST-TYPE:VOD") || u.startsWith("#EXT-X-ENDLIST")) {
                isVod = true
            }
            if (u.contains("-STREAM-INF") || u.startsWith("#EXT-X-MEDIA:")) {
                isMaster = true
            }
            TARGET_DURATION_RE.find(u)?.groupValues?.get(1)?.toDoubleOrNull()?.let {
                targetDuration = it
            }
            if (u.startsWith("#EXTINF")) {
                extInfIndices.add(i)
            }
        }

        if (isLive247 && !isVod) {
            if (extInfIndices.size >= 5) {
                val dur = if (targetDuration > 0.0) targetDuration else 5.0
                var skip = ceil(10.0 / dur).toInt()
                if (skip < 1) skip = 1
                if (skip > 3) skip = 3
                if (skip > extInfIndices.size - 3) skip = extInfIndices.size - 3

                if (skip > 0) {
                    val firstSegIdx = extInfIndices[0]
                    val cutIdx = extInfIndices[skip]
                    val header = lines.subList(0, firstSegIdx).toMutableList()
                    var keyLine = ""
                    var mapLine = ""
                    var discCount = 0

                    for (i in firstSegIdx until cutIdx) {
                        val u = lines[i]
                        if (u.startsWith("#EXT-X-KEY:")) keyLine = u
                        if (u.startsWith("#EXT-X-MAP:")) mapLine = u
                        if (u.startsWith("#EXT-X-DISCONTINUITY")) discCount++
                    }

                    for (i in header.indices) {
                        val u = header[i]
                        if (u.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
                            val baseSeq = u.substring(22).trim().toLongOrNull() ?: 0L
                            header[i] = "#EXT-X-MEDIA-SEQUENCE:${baseSeq + skip}"
                        } else if (u.startsWith("#EXT-X-DISCONTINUITY-SEQUENCE:")) {
                            val baseDisc = u.substring(30).trim().toLongOrNull() ?: 0L
                            header[i] = "#EXT-X-DISCONTINUITY-SEQUENCE:${baseDisc + discCount}"
                        }
                    }

                    if (keyLine.isNotEmpty()) header.add(keyLine)
                    if (mapLine.isNotEmpty()) header.add(mapLine)
                    val combined = ArrayList<String>(header.size + (lines.size - cutIdx))
                    combined.addAll(header)
                    combined.addAll(lines.subList(cutIdx, lines.size))
                    lines = combined
                }
            }

            var existingStartIdx = -1
            var insertAfterIdx = 0
            for (i in lines.indices) {
                val u = lines[i]
                if (u.startsWith("#EXT-X-START:")) existingStartIdx = i
                if (u.startsWith("#EXT-X-VERSION:") ||
                    u.startsWith("#EXT-X-TARGETDURATION:") ||
                    u.startsWith("#EXT-X-MEDIA-SEQUENCE:") ||
                    u.startsWith("#EXT-X-PLAYLIST-TYPE:")
                ) {
                    insertAfterIdx = i
                }
            }
            if (existingStartIdx >= 0) {
                lines.removeAt(existingStartIdx)
                if (existingStartIdx < insertAfterIdx) insertAfterIdx--
            }
            val pos = (insertAfterIdx + 1).coerceIn(0, lines.size)
            lines.add(pos, "#EXT-X-START:TIME-OFFSET=-15")
        }

        if (!isVod && !isMaster && isLive && seqState != null) {
            val segKeys = ArrayList<String>()
            val seen = HashMap<String, Int>()
            var seqLineIdx = -1

            for (i in lines.indices) {
                val u = lines[i]
                if (u.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
                    seqLineIdx = i
                } else if (u.isNotEmpty() && !u.startsWith("#")) {
                    val count = (seen[u] ?: 0) + 1
                    seen[u] = count
                    segKeys.add(if (count > 1) "$u#$count" else u)
                }
            }

            if (segKeys.isNotEmpty()) {
                if (!seqState.initialized) {
                    seqState.initialized = true
                    seqState.nextSeq = if (seqLineIdx >= 0) {
                        lines[seqLineIdx].substring(22).trim().toLongOrNull() ?: 0L
                    } else {
                        0L
                    }
                }
                for (key in segKeys) {
                    if (!seqState.seqMap.containsKey(key)) {
                        seqState.seqMap[key] = seqState.nextSeq++
                    }
                }
                val firstSeq = seqState.seqMap[segKeys[0]] ?: 0L
                val newLine = "#EXT-X-MEDIA-SEQUENCE:$firstSeq"
                if (seqLineIdx >= 0) {
                    lines[seqLineIdx] = newLine
                } else {
                    lines.add(1.coerceAtMost(lines.size), newLine)
                }
                val iter = seqState.seqMap.entries.iterator()
                while (iter.hasNext()) {
                    if (iter.next().value < firstSeq - 60L) {
                        iter.remove()
                    }
                }
            }
        }

        return lines.joinToString("\n")
    }
}
