package app.jixen.media.data.portal

import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.domain.model.CatalogItem
import app.jixen.media.domain.model.DetailResult
import app.jixen.media.domain.model.Episode
import app.jixen.media.domain.model.HomeResult
import app.jixen.media.domain.model.ResolvedStream
import app.jixen.media.domain.model.SearchResult
import app.jixen.media.domain.model.SubtitleTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

class MovieZoneFallback(
    private val httpFactory: HttpClientFactory,
) {
    private data class CacheItem<T>(val at: Long, val value: T)

    private val homeCache = ConcurrentHashMap<String, CacheItem<List<CatalogItem>>>()
    private val searchCache = ConcurrentHashMap<String, CacheItem<List<CatalogItem>>>()

    private val client by lazy {
        httpFactory.client().newBuilder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .build()
    }

    fun isMovieZoneId(id: String?): Boolean = !id.isNullOrEmpty() && id.startsWith("mz_")

    suspend fun home(root: String, pageNum: Int): HomeResult = withContext(Dispatchers.IO) {
        val r = root.lowercase().ifBlank { "movies" }
        val page = pageNum.coerceAtLeast(1)
        val (postType, rowName) = when (r) {
            "series" -> "tvshows" to "Series de TV"
            "anime" -> "animes" to "Anime"
            "kids" -> "movies" to "Animación y Familia"
            "featured" -> "movies" to "Novedades y Estrenos"
            else -> "movies" to "Películas"
        }
        val key = "home:$r:$page"
        homeCache[key]?.takeIf { System.currentTimeMillis() - it.at < CACHE_TTL_MS }?.let {
            return@withContext HomeResult(root = r, pageNum = page, items = it.value, cached = true)
        }

        val url = "$BASE_API/listing/movies?page=$page&orderBy=ID&order=desc&postType=$postType&postsPerPage=40"
        val json = fetchJson(url)
        val posts = json.optJSONObject("data")?.optJSONArray("posts") ?: JSONArray()
        val items = ArrayList<CatalogItem>(posts.length())
        for (i in 0 until posts.length()) {
            val item = toCatalogItem(posts.optJSONObject(i), r, rowName)
            if (item != null) items.add(item)
        }
        homeCache[key] = CacheItem(System.currentTimeMillis(), items)
        HomeResult(root = r, pageNum = page, items = items, cached = false)
    }

    suspend fun search(query: String, pageNum: Int): SearchResult = withContext(Dispatchers.IO) {
        val q = query.trim()
        if (q.isEmpty()) return@withContext SearchResult(emptyList(), 0, false)
        val page = pageNum.coerceAtLeast(1)
        val key = "search:${q.lowercase()}:$page"
        searchCache[key]?.takeIf { System.currentTimeMillis() - it.at < CACHE_TTL_MS }?.let {
            return@withContext SearchResult(items = it.value, total = it.value.size, cached = true)
        }

        val enc = URLEncoder.encode(q, "UTF-8")
        val movies = try {
            fetchJson("$BASE_API/search?q=$enc&postType=movies").optJSONObject("data")?.optJSONArray("posts")
        } catch (_: Throwable) { null }
        val tv = try {
            fetchJson("$BASE_API/search?q=$enc&postType=tvshows").optJSONObject("data")?.optJSONArray("posts")
        } catch (_: Throwable) { null }

        val seen = HashSet<String>()
        val items = ArrayList<CatalogItem>()
        for (arr in listOf(movies, tv)) {
            if (arr == null) continue
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("_id", "")
                if (id.isEmpty() || !seen.add(id)) continue
                val cat = if (obj.optString("type") == "tvshows") "series" else "movies"
                toCatalogItem(obj, cat, "Resultados de búsqueda")?.let { items.add(it) }
            }
        }
        searchCache[key] = CacheItem(System.currentTimeMillis(), items)
        SearchResult(items = items, total = items.size, cached = false)
    }

    suspend fun detail(rawId: String): DetailResult = withContext(Dispatchers.IO) {
        val (type, id) = parseId(rawId)
        val isSeries = type == "tvshows" || type == "animes" || type == "novels" || type == "ep"
        if (!isSeries) {
            return@withContext DetailResult(
                item = CatalogItem(
                    id = rawId,
                    title = "Película MovieZone",
                    kind = "película",
                    type = "movie",
                    category = "movies",
                    portal = false,
                    source = "moviezone",
                ),
                episodes = emptyList(),
                seasons = emptyList(),
                seasonNumbers = emptyList(),
            )
        }

        val json = fetchJson("$BASE_API/single/episodes/list?_id=${URLEncoder.encode(id, "UTF-8")}&season=1&page=1&postsPerPage=100")
        val data = json.optJSONObject("data")
        val posts = data?.optJSONArray("posts") ?: JSONArray()
        val seasonsArr = data?.optJSONArray("seasons")
        val seasonNums = ArrayList<Int>()
        if (seasonsArr != null) {
            for (i in 0 until seasonsArr.length()) {
                seasonsArr.optString(i, "").toIntOrNull()?.let { seasonNums.add(it) }
            }
        }
        if (seasonNums.isEmpty()) seasonNums.add(1)

        val episodes = ArrayList<Episode>(posts.length())
        for (i in 0 until posts.length()) {
            val ep = posts.optJSONObject(i) ?: continue
            val epId = ep.optString("_id", "")
            if (epId.isEmpty()) continue
            val num = ep.optInt("episode_number", i + 1)
            val title = ep.optString("title", "Episodio $num")
            val runtime = ep.optString("runtime", "")
            val still = ep.optJSONObject("images")?.optString("still", "").orEmpty()
            episodes.add(
                Episode(
                    id = "mz_ep_$epId",
                    title = title,
                    name = title,
                    number = num,
                    duration = if (runtime.isNotEmpty()) "$runtime min" else "",
                    quality = "HD",
                    picture = resolveImageUrl(still),
                    seriesId = rawId,
                )
            )
        }

        val itemTitle = episodes.firstOrNull()?.title ?: "Serie MovieZone"
        DetailResult(
            item = CatalogItem(
                id = rawId,
                title = itemTitle,
                kind = "serie",
                type = "teleplay",
                category = "series",
                portal = false,
                source = "moviezone",
            ),
            episodes = episodes,
            seasons = emptyList(),
            seasonNumbers = seasonNums,
        )
    }

    suspend fun resolve(contentId: String, seriesContentId: String?): ResolvedStream = withContext(Dispatchers.IO) {
        val target = if (!seriesContentId.isNullOrEmpty() && (contentId.isEmpty() || contentId == seriesContentId)) {
            seriesContentId
        } else {
            contentId
        }
        val (type, rawId) = parseId(target)
        val isSeries = type == "tvshows" || type == "animes" || type == "novels"
        val postId = if (isSeries) {
            try {
                val epJson = fetchJson("$BASE_API/single/episodes/list?_id=${URLEncoder.encode(rawId, "UTF-8")}&season=1&page=1&postsPerPage=1")
                epJson.optJSONObject("data")?.optJSONArray("posts")?.optJSONObject(0)?.optString("_id", "")
                    ?.takeIf { it.isNotEmpty() } ?: rawId
            } catch (_: Throwable) {
                rawId
            }
        } else {
            rawId
        }

        val playerJson = fetchJson("$BASE_API/player?postId=${URLEncoder.encode(postId, "UTF-8")}&demo=0")
        val embedsArr = playerJson.optJSONObject("data")?.optJSONArray("embeds") ?: JSONArray()
        val embeds = ArrayList<String>()
        for (i in 0 until embedsArr.length()) {
            val u = embedsArr.optJSONObject(i)?.optString("url", "").orEmpty()
            if (u.isNotEmpty() && !u.contains("embed.html?v=1")) embeds.add(u)
        }
        if (embeds.isEmpty()) throw IllegalStateException("MovieZone: no hay servidores de video disponibles")

        val sorted = embeds.sortedBy {
            if (it.contains("vimeos.net") || it.contains("videoapp.zip")) 0 else 1
        }
        for (embedUrl in sorted) {
            val resolved = try {
                when {
                    embedUrl.contains("videoapp.zip") -> {
                        val html = fetchText(embedUrl, mapOf("Referer" to "https://lamovie.org/"))
                        val iframe = IFRAME_RE.find(html)?.groupValues?.get(1)
                        if (iframe != null) extractFromVimeos(iframe) else null
                    }
                    embedUrl.contains("vimeos.net") -> extractFromVimeos(embedUrl)
                    else -> null
                }
            } catch (_: Throwable) {
                null
            }
            if (resolved != null) return@withContext resolved
        }
        throw IllegalStateException("MovieZone: no se pudo extraer stream compatible")
    }

    private fun extractFromVimeos(embedUrl: String): ResolvedStream? {
        val html = fetchText(embedUrl, mapOf("Referer" to "https://lamovie.org/"))
        val inputs = parseHiddenInputs(html)
        if (inputs.any { it.first == "pg_challenge" }) {
            val action = formActionOf(html, embedUrl)
            val posted = fetchPost(
                action,
                mapOf("Referer" to "https://lamovie.org/", "Origin" to "https://vimeos.net"),
                inputs,
            )
            extractPlaybackGrant(posted)?.let { (url, cred) ->
                return ResolvedStream(
                    url = url,
                    mime = "application/vnd.apple.mpegurl",
                    headers = mapOf(
                        "Referer" to "https://vimeos.net/",
                        "User-Agent" to USER_AGENT,
                        "X-XVS-Playback" to cred,
                    ),
                    isHls = true,
                    source = "moviezone",
                )
            }
            return null
        }

        val unpacked = unpackDeanEdwards(html) ?: return null
        val m3u8 = M3U8_FILE_RE.find(unpacked)?.groupValues?.get(1) ?: return null
        return ResolvedStream(
            url = m3u8,
            mime = "application/vnd.apple.mpegurl",
            headers = mapOf("Referer" to "https://vimeos.net/", "User-Agent" to USER_AGENT),
            subtitles = extractSubtitles(unpacked),
            isHls = true,
            source = "moviezone",
        )
    }

    private fun parseId(raw: String): Pair<String, String> {
        val clean = raw.removePrefix("mz_")
        val parts = clean.split('_')
        return if (parts.size >= 2) {
            parts[0] to parts.drop(1).joinToString("_")
        } else {
            "movies" to clean
        }
    }

    private fun toCatalogItem(obj: JSONObject?, root: String, row: String): CatalogItem? {
        if (obj == null) return null
        val rawId = obj.optString("_id", "")
        if (rawId.isEmpty()) return null
        val type = obj.optString("type", "")
        val isSeries = type == "tvshows" || type == "animes" || type == "novels" || type == "wwe"
        val isColl = type == "collections"
        val title = obj.optString("title", "").ifEmpty { obj.optString("original_title", "") }
        val releaseDate = obj.optString("release_date", "")
        var year = "—"
        if (releaseDate.length >= 4) {
            releaseDate.substring(0, 4).toIntOrNull()?.takeIf { it in 1901..2099 }?.let {
                year = it.toString()
            }
        }
        if (year == "—") {
            YEAR_RE.find(title)?.groupValues?.get(1)?.let { year = it }
        }

        var poster = ""
        var backdrop = ""
        val imagesArr = obj.optJSONArray("images")
        val imagesObj = obj.optJSONObject("images")
        if (imagesArr != null && imagesArr.length() > 0) {
            imagesArr.optJSONObject(0)?.let {
                poster = resolveImageUrl(it.optString("poster", ""))
                backdrop = resolveImageUrl(it.optString("backdrop", ""))
            }
        } else if (imagesObj != null) {
            poster = resolveImageUrl(imagesObj.optString("poster", ""))
            backdrop = resolveImageUrl(imagesObj.optString("backdrop", ""))
        }
        if (poster.isEmpty()) {
            val galleries = obj.optJSONArray("galleries")
            val first = galleries?.optString(0, "").orEmpty().trim().lineSequence().firstOrNull().orEmpty()
            if (first.isNotEmpty()) {
                poster = if (first.startsWith("http")) first else "https://image.tmdb.org/t/p/w500$first"
            }
        }

        val score = obj.optString("rating", "").ifEmpty { obj.optString("community_rating", "—") }
        val runtime = obj.optDouble("runtime", 0.0)
        val duration = if (runtime > 0.0) "${Math.round(runtime)} min" else ""

        return CatalogItem(
            id = "mz_${type.ifEmpty { if (isSeries) "tvshows" else "movies" }}_$rawId",
            title = title,
            name = title,
            category = root.ifEmpty { if (isSeries) "series" else "movies" },
            kind = if (isSeries || isColl) "serie" else "película",
            score = score.ifEmpty { "—" },
            year = year,
            duration = duration,
            synopsis = obj.optString("overview", ""),
            poster = poster,
            landscape = backdrop.ifEmpty { poster },
            backdrop = backdrop.ifEmpty { poster },
            type = if (isSeries || isColl) "teleplay" else "movie",
            alias = obj.optString("original_title", ""),
            releaseDate = releaseDate,
            tagline = obj.optString("tagline", ""),
            volumeCount = if (isSeries) 1 else 0,
            row = row,
            portal = false,
            source = "moviezone",
        )
    }

    private fun resolveImageUrl(raw: String): String {
        val t = raw.trim()
        return when {
            t.isEmpty() -> ""
            t.startsWith("http://") || t.startsWith("https://") -> t
            t.startsWith("/") -> "$UPLOADS_BASE$t"
            else -> "$UPLOADS_BASE/$t"
        }
    }

    private fun fetchJson(url: String): JSONObject = JSONObject(fetchText(url, emptyMap()))

    private fun fetchText(url: String, headers: Map<String, String>): String {
        val b = Request.Builder()
            .url(url)
            .header("User-Agent", USER_AGENT)
            .header("Accept", "text/html,application/json,*/*")
            .header("Accept-Language", "es-ES,es;q=0.9,en;q=0.8")
        for ((k, v) in headers) b.header(k, v)
        client.newCall(b.build()).execute().use { resp ->
            if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code} en $url")
            return resp.body?.string().orEmpty()
        }
    }

    private fun fetchPost(url: String, headers: Map<String, String>, fields: List<Pair<String, String>>): String {
        val form = FormBody.Builder()
        for ((k, v) in fields) form.add(k, v)
        val b = Request.Builder()
            .url(url)
            .post(form.build())
            .header("User-Agent", USER_AGENT)
            .header("Accept", "text/html,application/json,*/*")
            .header("Accept-Language", "es-ES,es;q=0.9,en;q=0.8")
        for ((k, v) in headers) b.header(k, v)
        client.newCall(b.build()).execute().use { resp ->
            if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code} en $url")
            return resp.body?.string().orEmpty()
        }
    }

    private fun parseHiddenInputs(html: String): List<Pair<String, String>> {
        val out = ArrayList<Pair<String, String>>()
        for (m in INPUT_TAG_RE.findAll(html)) {
            val attrs = m.groupValues[1]
            val name = NAME_ATTR_RE.find(attrs)?.groupValues?.get(1) ?: continue
            val value = VALUE_ATTR_RE.find(attrs)?.groupValues?.get(1)?.let(::decodeEntities).orEmpty()
            out.add(name to value)
        }
        return out
    }

    private fun formActionOf(html: String, fallback: String): String {
        val act = FORM_ACTION_RE.find(html)?.groupValues?.get(1) ?: return fallback
        return try {
            URI(fallback).resolve(decodeEntities(act)).toString()
        } catch (_: Throwable) {
            fallback
        }
    }

    private fun extractPlaybackGrant(html: String): Pair<String, String>? {
        val marker = html.indexOf("XVSPlaybackGuard.create(")
        if (marker < 0) return null
        val start = html.indexOf('{', marker)
        if (start < 0) return null
        var depth = 0
        var end = -1
        val limit = minOf(html.length, start + 8192)
        for (i in start until limit) {
            when (html[i]) {
                '{' -> depth++
                '}' -> {
                    depth--
                    if (depth == 0) {
                        end = i
                        break
                    }
                }
            }
        }
        if (end < 0) return null
        return try {
            val json = JSONObject(decodeEntities(html.substring(start, end + 1)))
            val url = json.optString("url", "")
            val cred = json.optString("credential", "")
            if ((url.startsWith("http://") || url.startsWith("https://")) && HEX64_RE.matches(cred)) {
                url to cred
            } else null
        } catch (_: Throwable) {
            null
        }
    }

    /**
     * Pure-Kotlin base-N Dean Edwards unpacker (zero eval/JS engine required).
     */
    private fun unpackDeanEdwards(html: String): String? {
        val m = PACKER_RE.find(html) ?: return null
        val payload = m.groupValues[1].replace("\\'", "'").replace("\\\\", "\\")
        val radix = m.groupValues[2].toIntOrNull() ?: return null
        val dict = m.groupValues[3].split('|')
        return WORD_RE.replace(payload) { match ->
            val token = match.value
            val idx = decodeBaseN(token, radix)
            if (idx in dict.indices && dict[idx].isNotEmpty()) dict[idx] else token
        }
    }

    private fun decodeBaseN(token: String, radix: Int): Int {
        var value = 0
        for (ch in token) {
            val digit = when (ch) {
                in '0'..'9' -> ch - '0'
                in 'a'..'z' -> 10 + (ch - 'a')
                in 'A'..'Z' -> 36 + (ch - 'A')
                else -> return -1
            }
            if (digit >= radix) return -1
            value = value * radix + digit
        }
        return value
    }

    private fun extractSubtitles(unpacked: String): List<SubtitleTrack> {
        val out = ArrayList<SubtitleTrack>()
        for (m in SUB_RE.findAll(unpacked)) {
            val url = m.groupValues[1]
            val label = m.groupValues[2].lowercase()
            val lang = if (label.contains("span") || label.contains("es")) "es" else "en"
            out.add(SubtitleTrack(lang = lang, url = url, format = "vtt"))
            if (out.size >= 10) break
        }
        return out
    }

    private fun decodeEntities(s: String): String = s
        .replace("&quot;", "\"")
        .replace("&#039;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")

    companion object {
        private const val BASE_API = "https://lamovie.org/wp-api/v1"
        private const val UPLOADS_BASE = "https://lamovie.org/wp-content/uploads"
        private const val USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        private const val CACHE_TTL_MS = 300_000L

        private val YEAR_RE = Regex("""\((\d{4})\)""")
        private val IFRAME_RE = Regex("""<iframe[^>]+src=["'](https?://[^"']+)["']""", RegexOption.IGNORE_CASE)
        private val M3U8_FILE_RE = Regex("""file:\s*["'](https?://[^"']+\.m3u8[^"']*)["']""")
        private val SUB_RE = Regex("""file:\s*["'](https?://[^"']+\.vtt[^"']*)["'][^}]*label:\s*["']([^"']+)["']""")
        private val INPUT_TAG_RE = Regex("""<input\b([^>]*)>""", RegexOption.IGNORE_CASE)
        private val NAME_ATTR_RE = Regex("""name=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
        private val VALUE_ATTR_RE = Regex("""value=["']([^"']*)["']""", RegexOption.IGNORE_CASE)
        private val FORM_ACTION_RE = Regex("""<form\b[^>]*\baction=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
        private val HEX64_RE = Regex("""^[0-9a-f]{64}$""")
        private val PACKER_RE = Regex("""eval\(function\(p,a,c,k,e,d\)[\s\S]*?\}\('((?:\\.|[^'\\])*)',\s*(\d+),\s*\d+,\s*'([^']*)'\.split\('\|'\)\)""")
        private val WORD_RE = Regex("""\b[0-9a-zA-Z]+\b""")
    }
}
