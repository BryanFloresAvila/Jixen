package app.jixen.media.data.portal

import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.domain.model.LiveStreamResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

class TvPlusResolver(
    private val httpFactory: HttpClientFactory,
) {
    private data class CacheEntry(
        val url: String,
        val headers: Map<String, String>,
        val expiresAt: Long,
        val at: Long,
    )

    private val cache = ConcurrentHashMap<String, CacheEntry>()
    private val deadUntil = ConcurrentHashMap<String, Long>()

    @Volatile
    private var hostDeadUntil: Long = 0L

    private val client by lazy {
        httpFactory.client().newBuilder()
            .connectTimeout(3500, TimeUnit.MILLISECONDS)
            .readTimeout(6000, TimeUnit.MILLISECONDS)
            .build()
    }

    suspend fun resolve(rawCode: String, force: Boolean = false): LiveStreamResult = withContext(Dispatchers.IO) {
        val code = rawCode.removePrefix("tvplus:").lowercase().trim()
        val now = System.currentTimeMillis()
        val cached = cache[code]
        if (cached != null && now < cached.expiresAt && (!force || now - cached.at < FORCE_KEEP_MS)) {
            return@withContext LiveStreamResult(
                url = cached.url,
                headers = cached.headers,
                name = code,
                isHls = true,
            )
        }
        if (!force && hostDeadUntil > now) {
            throw IllegalStateException("Fuente TvPlus temporalmente fuera de línea")
        }
        if (!force && (deadUntil[code] ?: 0L) > now) {
            throw IllegalStateException("Señal TvPlus no disponible en la fuente ($code); se reintenta en 1 minuto")
        }

        val page = CHANNELS[code] ?: "https://www.tvplusgratis.org/$code-en-vivo.php"
        var lastReason = ""

        for (prefix in listOf("live", "live2", "live3", "live4")) {
            val coreUrl = "https://www.tvplusgratis.org/$prefix/core.php?canal=$code"
            try {
                val coreHtml = httpGet(coreUrl, mapOf("Referer" to page, "Accept" to "text/html,*/*"))
                val decoded = decodeHtml(coreHtml)
                findPlaylist(decoded)?.let { playlist ->
                    return@withContext storeAndReturn(code, playlist, coreUrl)
                }
                val bridge = findStreamBridge(decoded)
                if (bridge == null) {
                    lastReason = "sin stream.php"
                    continue
                }
                val bridgeHtml = httpGet(bridge, mapOf("Referer" to page, "Accept" to "text/html,*/*"))
                val playlist = findPlaylist(decodeHtml(bridgeHtml))
                if (playlist == null) {
                    lastReason = "sin playlist"
                    continue
                }
                val manifest = httpGet(playlist, mapOf("Referer" to bridge))
                if (manifest.contains("#EXTM3U", ignoreCase = true)) {
                    return@withContext storeAndReturn(code, playlist, bridge)
                }
                lastReason = "manifiesto inválido"
            } catch (t: Throwable) {
                lastReason = t.message ?: t.javaClass.simpleName
                if (TIMEOUT_RE.containsMatchIn(lastReason)) {
                    hostDeadUntil = System.currentTimeMillis() + 60_000L
                    deadUntil[code] = System.currentTimeMillis() + 60_000L
                    throw IllegalStateException("Servidor TvPlus no responde ($lastReason)")
                }
            }
        }

        deadUntil[code] = System.currentTimeMillis() + 60_000L
        throw IllegalStateException("Señal TvPlus no disponible en la fuente ($code)" + if (lastReason.isNotEmpty()) " [$lastReason]" else "")
    }

    private fun storeAndReturn(code: String, url: String, referer: String): LiveStreamResult {
        val now = System.currentTimeMillis()
        val expMs = expiryFromToken(url)
        val expiresAt = if (expMs > now) expMs - 60_000L else now + 2_700_000L
        val headers = mapOf("User-Agent" to "Mozilla/5.0", "Referer" to referer)
        cache[code] = CacheEntry(url, headers, expiresAt, now)
        return LiveStreamResult(url = url, headers = headers, name = code, isHls = true)
    }

    private fun httpGet(url: String, headers: Map<String, String>): String {
        val b = Request.Builder().url(url).header("User-Agent", "Mozilla/5.0")
        for ((k, v) in headers) b.header(k, v)
        client.newCall(b.build()).execute().use { resp ->
            if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code}")
            return resp.body?.string().orEmpty().take(MAX_BODY_CHARS)
        }
    }

    private fun decodeHtml(input: String): String = input
        .replace("\\x2F", "/")
        .replace("\\/", "/")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")

    private fun findPlaylist(html: String): String? = PLAYLIST_RE.find(html)?.value
    private fun findStreamBridge(html: String): String? = BRIDGE_RE.find(html)?.value

    private fun expiryFromToken(url: String): Long {
        val tok = TOKEN_RE.find(url)?.groupValues?.get(1) ?: return 0L
        for (part in tok.split('-')) {
            val v = part.toLongOrNull() ?: continue
            if (v in 1_000_000_001L..3_999_999_999L) return v * 1000L
        }
        return 0L
    }

    companion object {
        private const val MAX_BODY_CHARS = 4_000_000
        private const val FORCE_KEEP_MS = 600_000L

        private val PLAYLIST_RE = Regex("""https?://[^\s'"<>`\\]*/playlist/[0-9]+/index\.m3u8\?token=[a-zA-Z0-9_-]+""")
        private val BRIDGE_RE = Regex("""https?://[^\s'"<>`\\]*/stream\.php\?[^\s'"<>`\\]+""")
        private val TOKEN_RE = Regex("""token=([^&]+)""")
        private val TIMEOUT_RE = Regex("""tiempo agotado|timed out|timeout|ECONNREFUSED|ETIMEDOUT""", RegexOption.IGNORE_CASE)

        private val CHANNELS = mapOf(
            "directvsports" to "https://www.tvplusgratis.org/directv-sports-en-vivo.php",
            "directvsports2" to "https://www.tvplusgratis.org/directv-sports-2-en-vivo.php",
            "directvsportsplus" to "https://www.tvplusgratis.org/directv-sports-plus-en-vivo.php",
            "espn" to "https://www.tvplusgratis.org/espn-en-vivo.php",
            "espn2" to "https://www.tvplusgratis.org/espn-2-en-vivo.php",
            "espn3" to "https://www.tvplusgratis.org/espn-3-en-vivo.php",
            "espn4" to "https://www.tvplusgratis.org/espn-4-en-vivo.php",
            "espn5" to "https://www.tvplusgratis.org/espn-5-en-vivo.php",
            "espn6" to "https://www.tvplusgratis.org/espn-6-en-vivo.php",
            "espn7" to "https://www.tvplusgratis.org/espn-7-en-vivo.php",
            "espnpremiumlat" to "https://www.tvplusgratis.org/espn-premium-en-vivo.php",
            "espnmexico" to "https://www.tvplusgratis.org/espn-mexico-en-vivo.php",
            "espn2mexico" to "https://www.tvplusgratis.org/espn-2-mexico-en-vivo.php",
            "espn3mexico" to "https://www.tvplusgratis.org/espn-3-mexico-en-vivo.php",
            "espn4mexico" to "https://www.tvplusgratis.org/espn-4-mexico-en-vivo.php",
            "espn5mexico" to "https://www.tvplusgratis.org/espn-5-mexico-en-vivo.php",
            "tycsports" to "https://www.tvplusgratis.org/tyc-sports-en-vivo.php",
            "tudn" to "https://www.tvplusgratis.org/tudn-en-vivo.php",
            "skysportslaliga" to "https://www.tvplusgratis.org/sky-sports-la-liga-en-vivo.php",
            "movistarligadecampeones" to "https://www.tvplusgratis.org/movistar-liga-campeones-en-vivo.php",
            "foxsports" to "https://www.tvplusgratis.org/fox-sports-en-vivo.php",
            "liga1" to "https://www.tvplusgratis.org/liga-1-en-vivo.php",
            "liga1max" to "https://www.tvplusgratis.org/liga-1-max-en-vivo.php",
            "aztecadeportes" to "https://www.tvplusgratis.org/azteca-deportes-en-vivo.php",
            "beinsportsxtra" to "https://www.tvplusgratis.org/bein-sports-xtra-en-vivo.php",
        )
    }
}
