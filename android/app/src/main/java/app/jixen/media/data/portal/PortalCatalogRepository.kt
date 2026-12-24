package app.jixen.media.data.portal

import app.jixen.media.data.config.PortalConfigStore
import app.jixen.media.data.config.SeedStore
import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.domain.crypto.LiveStreamSigner
import app.jixen.media.domain.model.BackupSource
import app.jixen.media.domain.model.CatalogItem
import app.jixen.media.domain.model.DetailResult
import app.jixen.media.domain.model.Episode
import app.jixen.media.domain.model.HomeResult
import app.jixen.media.domain.model.LiveCategory
import app.jixen.media.domain.model.LiveChannel
import app.jixen.media.domain.model.LiveChannelsPage
import app.jixen.media.domain.model.LiveStreamResult
import app.jixen.media.domain.model.M3uChannel
import app.jixen.media.domain.model.MediaInfoResult
import app.jixen.media.domain.model.MediaTrack
import app.jixen.media.domain.model.PortalApiException
import app.jixen.media.domain.model.ResolveOptions
import app.jixen.media.domain.model.ResolvedStream
import app.jixen.media.domain.model.SearchResult
import app.jixen.media.domain.model.Season
import app.jixen.media.domain.model.SeedCredential
import app.jixen.media.domain.model.SubtitleTrack
import app.jixen.media.domain.parser.M3uParser
import app.jixen.media.domain.repository.CatalogRepository
import app.jixen.media.domain.repository.LiveRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

class PortalCatalogRepository(
    private val sessionManager: SessionManager,
    private val configStore: PortalConfigStore,
    private val seedStore: SeedStore,
    private val fileStore: JsonFileStore,
    private val movieZone: MovieZoneFallback,
    private val httpFactory: HttpClientFactory,
) : CatalogRepository, LiveRepository {

    private data class TreeEntry(val at: Long, val items: List<CatalogItem>)
    private data class SearchEntry(val at: Long, val items: List<CatalogItem>)
    private data class LiveListEntry(val at: Long, val channels: List<LiveChannel>, val hasMore: Boolean)
    private data class LiveResolveEntry(val at: Long, val stream: LiveStreamResult)
    private data class PlayEntry(val at: Long, val play: JSONObject, val episode: JSONObject, val tracks: List<JSONObject>)
    private data class SlbEntry(val at: Long, val slb: JSONObject)
    private data class M3uEntry(val at: Long, val channels: List<M3uChannel>)
    private data class RotationState(var attempt: Int = 0, val tried: MutableSet<String> = HashSet())
    private data class VodCdn(val bases: List<String>, val auth: String)
    private data class LiveCdn(val cflHost: String, val authBase: String)

    private val bgScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val treeCache = ConcurrentHashMap<String, TreeEntry>()
    private val itemCache = ConcurrentHashMap<String, CatalogItem>()
    private val searchCache = ConcurrentHashMap<String, SearchEntry>()
    private val playCache = ConcurrentHashMap<String, PlayEntry>()
    private val liveListCache = ConcurrentHashMap<String, LiveListEntry>()
    private val liveChannelCache = ConcurrentHashMap<String, LiveChannel>()
    private val liveResolveCache = ConcurrentHashMap<String, LiveResolveEntry>()
    private val liveRotations = ConcurrentHashMap<String, RotationState>()
    private val m3uCache = ConcurrentHashMap<String, M3uEntry>()
    private val treeRefreshing = ConcurrentHashMap.newKeySet<String>()
    private val liveRefreshing = ConcurrentHashMap.newKeySet<String>()

    @Volatile
    private var liveCategoriesCache: List<LiveCategory> = emptyList()
    @Volatile
    private var slbCache: SlbEntry? = null
    @Volatile
    private var carriedLiveSeed: Pair<Long, SeedCredential>? = null

    private val swrHomeHits = AtomicInteger(0)
    private val swrHomeRefreshes = AtomicInteger(0)
    private val swrLiveHits = AtomicInteger(0)
    private val swrLiveRefreshes = AtomicInteger(0)
    private val swrSavedAt = AtomicLong(0L)

    private val m3uClient by lazy {
        httpFactory.client().newBuilder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .build()
    }

    init {
        loadSwrCache()
    }

    fun swrStatus(): JSONObject = JSONObject()
        .put("file", SWR_FILE)
        .put("treeEntries", treeCache.size)
        .put("liveEntries", liveListCache.size)
        .put("homeHits", swrHomeHits.get())
        .put("homeBgRefreshes", swrHomeRefreshes.get())
        .put("liveHits", swrLiveHits.get())
        .put("liveBgRefreshes", swrLiveRefreshes.get())
        .put("savedAt", swrSavedAt.get())

    override fun channelName(channelCode: String): String =
        liveChannelCache[channelCode]?.name ?: channelCode

    override suspend fun home(root: String, pageNum: Int): HomeResult {
        val r = if (configStore.hasRoot(root)) root else "movies"
        val page = pageNum.coerceAtLeast(1)
        val key = "$r:$page"
        val now = System.currentTimeMillis()
        val cached = treeCache[key]

        if (cached != null && cached.items.isNotEmpty() && now - cached.at < TREE_TTL_MS) {
            return HomeResult(root = r, pageNum = page, items = cached.items, cached = true)
        }
        if (cached != null && cached.items.isNotEmpty() && now - cached.at < SWR_STALE_TTL_MS) {
            swrHomeHits.incrementAndGet()
            if (treeRefreshing.add(key)) {
                swrHomeRefreshes.incrementAndGet()
                bgScope.launch {
                    try {
                        fetchHomeFresh(r, page)
                    } catch (_: Throwable) {
                    } finally {
                        treeRefreshing.remove(key)
                    }
                }
            }
            return HomeResult(root = r, pageNum = page, items = cached.items, cached = true, stale = true)
        }

        val fresh = withTimeoutOrNull(HOME_RACE_MS) {
            try {
                fetchHomeFresh(r, page)
            } catch (_: Throwable) {
                null
            }
        }
        if (fresh != null && fresh.items.isNotEmpty()) return fresh

        return try {
            val mz = movieZone.home(r, page)
            if (mz.items.isNotEmpty()) {
                treeCache[key] = TreeEntry(System.currentTimeMillis(), mz.items)
                saveSwrCacheAsync()
            }
            mz
        } catch (mzErr: Throwable) {
            fetchHomeFresh(r, page)
        }
    }

    private suspend fun fetchHomeFresh(root: String, page: Int): HomeResult {
        sessionManager.ensureSession()
        val resp = sessionManager.callPortal(
            "getNextColumns",
            JSONObject()
                .put("columnCode", configStore.rootCode(root))
                .put("pageNum", page)
                .put("pageSize", 60)
                .put("version", ""),
            urgent = true,
        )
        val items = itemsFromTree(resp, root)
        val key = "$root:$page"
        if (items.isNotEmpty()) {
            treeCache[key] = TreeEntry(System.currentTimeMillis(), items)
            pruneMap(treeCache, 32) { it.at }
            saveSwrCacheAsync()
            bgScope.launch {
                try {
                    val enriched = enrichCatalog(root, items)
                    if (enriched.size > items.size) {
                        treeCache[key] = TreeEntry(System.currentTimeMillis(), enriched)
                        saveSwrCacheAsync()
                    }
                } catch (_: Throwable) {
                }
            }
            return HomeResult(root = root, pageNum = page, items = items, cached = false)
        }
        val mz = try { movieZone.home(root, page) } catch (_: Throwable) { null }
        if (mz != null && mz.items.isNotEmpty()) return mz
        val enriched = enrichCatalog(root, items)
        treeCache[key] = TreeEntry(System.currentTimeMillis(), enriched)
        saveSwrCacheAsync()
        return HomeResult(root = root, pageNum = page, items = enriched, cached = false)
    }

    private suspend fun enrichCatalog(root: String, base: List<CatalogItem>): List<CatalogItem> {
        val seeds = ROOT_SEEDS[root] ?: return base
        if (base.size >= 90) return base
        val out = base.toMutableList()
        val seen = out.mapTo(HashSet()) { it.id }
        val cat = PortalConfigStore.ROOT_CATEGORY[root].orEmpty()

        for ((query, rowName) in seeds) {
            if (out.size >= 90) break
            val res = try { search(query, 1) } catch (_: Throwable) { null } ?: continue
            for (item in res.items) {
                if (out.size >= 90) break
                if (item.id.isEmpty() || seen.contains(item.id)) continue
                if (root == "movies" && item.type == "teleplay") continue
                if (root == "series" && item.type == "movie") continue
                val adjusted = item.copy(
                    category = if (cat.isNotEmpty() && !item.category.contains(cat)) cat else item.category,
                    row = item.row.ifEmpty { rowName },
                )
                seen.add(adjusted.id)
                out.add(adjusted)
            }
            delay(30L)
        }
        return out
    }

    override suspend fun search(query: String, pageNum: Int): SearchResult {
        val q = query.trim()
        if (q.isEmpty()) return SearchResult(emptyList(), 0, false)
        val page = pageNum.coerceAtLeast(1)
        val key = "${q.lowercase()}:p$page"
        searchCache[key]?.takeIf { System.currentTimeMillis() - it.at < SEARCH_TTL_MS }?.let {
            return SearchResult(items = it.items, total = it.items.size, cached = true)
        }

        return try {
            sessionManager.ensureSession()
            val resp = sessionManager.callPortal(
                "v3/searchByName",
                JSONObject()
                    .put("value", q)
                    .put("type", "1")
                    .put("columnId", "")
                    .put("filter", "")
                    .put("pageNum", page)
                    .put("pageSize", 50),
            )
            val list = resp.optJSONArray("searchItemList") ?: JSONArray()
            val seen = HashSet<String>()
            val items = ArrayList<CatalogItem>()
            for (i in 0 until list.length()) {
                val sub = list.optJSONObject(i)?.optJSONArray("itemList") ?: continue
                for (j in 0 until sub.length()) {
                    val item = itemFromAsset(sub.optJSONObject(j), "", null) ?: continue
                    if (seen.add(item.id)) {
                        items.add(item)
                        remember(item)
                    }
                }
            }
            if (items.isEmpty()) {
                val mz = try { movieZone.search(q, page) } catch (_: Throwable) { null }
                if (mz != null && mz.items.isNotEmpty()) return mz
            }
            searchCache[key] = SearchEntry(System.currentTimeMillis(), items)
            pruneMap(searchCache, 16) { it.at }
            SearchResult(items = items, total = resp.optInt("totalSize", items.size), cached = false)
        } catch (err: Throwable) {
            try {
                val mz = movieZone.search(q, page)
                if (mz.items.isNotEmpty()) return mz
            } catch (_: Throwable) {
            }
            throw err
        }
    }

    override suspend fun detail(contentId: String): DetailResult {
        val id = contentId.trim()
        if (id.isEmpty()) throw IllegalArgumentException("falta contentId")
        if (movieZone.isMovieZoneId(id)) return movieZone.detail(id)

        sessionManager.ensureSession()
        val cachedItem = itemCache[id]
        val initialType = if (
            cachedItem != null && (cachedItem.kind == "serie" || cachedItem.type == "teleplay")
        ) "0" else "1"

        val resp = try {
            sessionManager.callPortal(
                "v4/getItemData",
                JSONObject()
                    .put("contentId", id)
                    .put("type", initialType)
                    .put("sortType", "0")
                    .put("language", "en")
                    .put("macAddr", PortalConfigStore.FIXED_MAC),
            )
        } catch (firstErr: Throwable) {
            val altType = if (initialType == "1") "0" else "1"
            try {
                sessionManager.callPortal(
                    "v4/getItemData",
                    JSONObject()
                        .put("contentId", id)
                        .put("type", altType)
                        .put("sortType", "0")
                        .put("language", "en")
                        .put("macAddr", PortalConfigStore.FIXED_MAC),
                )
            } catch (secondErr: Throwable) {
                val isPortalErr = secondErr is PortalApiException ||
                    secondErr.message.orEmpty().contains("portal", ignoreCase = true)
                if (isPortalErr) {
                    return DetailResult(
                        item = cachedItem ?: CatalogItem(id = id, title = "", kind = "película", portal = true),
                        episodes = emptyList(),
                        seasons = emptyList(),
                    )
                }
                throw secondErr
            }
        }

        val asset = resp.optJSONObject("assetData")
            ?: return DetailResult(
                item = cachedItem ?: throw IllegalStateException("el portal no devolvió datos del título"),
                episodes = emptyList(),
                seasons = emptyList(),
            )

        val baseItem = itemFromAsset(asset, cachedItem?.category.orEmpty(), null)
            ?: throw IllegalStateException("el portal no devolvió datos del título")
        val item = if (cachedItem != null) {
            baseItem.copy(row = cachedItem.row, category = cachedItem.category)
        } else {
            baseItem
        }
        remember(item)

        val episodes = ArrayList<Episode>()
        val simpleList = asset.optJSONArray("simpleProgramList")
        if (simpleList != null) {
            for (i in 0 until simpleList.length()) {
                val ep = simpleList.optJSONObject(i) ?: continue
                episodes.add(
                    Episode(
                        id = ep.optString("contentId", "").trim(),
                        title = ep.optString("name", ""),
                        name = ep.optString("name", ""),
                        number = ep.optInt("seriesNumber", i + 1),
                        duration = ep.optString("duration", ""),
                        quality = ep.optString("quality", ""),
                        picture = firstNonBlank(ep, "picture", "pic", "image", "cover", "posterUrl", "poster"),
                        description = firstNonBlank(ep, "description", "desc", "synopsis", "shortDescription", "introduce"),
                    )
                )
            }
        }

        val seasons = ArrayList<Season>()
        val seasonList = asset.optJSONArray("sameSeasonSeriesList")
        if (seasonList != null) {
            for (i in 0 until seasonList.length()) {
                val s = seasonList.optJSONObject(i) ?: continue
                val sid = s.optString("contentId", "").trim()
                if (sid.isNotEmpty()) {
                    seasons.add(Season(id = sid, number = s.optInt("seasonNumber", i + 1)))
                }
            }
        }

        return DetailResult(item = item, episodes = episodes, seasons = seasons)
    }

    override suspend fun mediaInfo(contentId: String, seriesContentId: String?): MediaInfoResult {
        if (movieZone.isMovieZoneId(contentId) || movieZone.isMovieZoneId(seriesContentId)) {
            val defaultTrack = MediaTrack(
                codec = "H264",
                format = "hls",
                quality = "HD",
                height = 720,
                bitrateKbps = 0.0,
                frameRate = 0.0,
                index = 0,
                audio = "Español Latino",
            )
            return MediaInfoResult(
                name = "MovieZone",
                audio = "Español Latino",
                subtitles = emptyList(),
                tracks = listOf(defaultTrack),
                selected = defaultTrack,
                duration = 0.0,
            )
        }
        val entry = loadPlay(contentId, seriesContentId.orEmpty())
        val first = entry.tracks[0]
        val tracks = entry.tracks.mapIndexed { idx, t -> trackSummary(t, idx) }
        val dur = durationSeconds(
            first.optString("duration", "")
                .ifEmpty { entry.episode.optString("duration", "") }
                .ifEmpty { entry.play.optString("duration", "") }
        )
        return MediaInfoResult(
            name = entry.play.optString("name", ""),
            audio = first.optString("audioInfo", "").trim(),
            subtitles = subtitleList(entry.episode),
            tracks = tracks,
            selected = tracks[0],
            duration = dur,
        )
    }

    override suspend fun resolveVod(
        contentId: String,
        seriesContentId: String?,
        options: ResolveOptions,
    ): ResolvedStream {
        if (movieZone.isMovieZoneId(contentId) || movieZone.isMovieZoneId(seriesContentId)) {
            return movieZone.resolve(contentId, seriesContentId)
        }

        val qPref = when (options.quality.trim().lowercase()) {
            "720", "save" -> "720"
            "1080" -> "1080"
            "2160" -> "2160"
            else -> "auto"
        }

        return try {
            val entry = loadPlay(contentId, seriesContentId.orEmpty())
            val ranked = entry.tracks.sortedBy { trackScore(it, qPref, options.hevc, options.uhd) }
            val chosenIdx = options.trackIndex?.takeIf { it in ranked.indices } ?: 0
            val chosen = ranked[chosenIdx]
            val license = chosen.optJSONArray("licenseList")
                ?.optJSONObject(0)
                ?.optString("license", "")
                ?.trim()
                .orEmpty()
            if (license.isEmpty()) throw IllegalStateException("el portal no devolvió licencia de reproducción")

            val slb = getSlb()
            val cdns = vodCdns(slb)
            if (cdns.isEmpty()) throw IllegalStateException("el portal no expuso CDN de vod libre")

            val cfg = configStore.snapshot()
            val ext = if (chosen.optString("videoFormat", "").trim().equals("ts", ignoreCase = true)) "ts" else "mp4"
            val pathSuffix = "/vod/${chosen.optString("contentId", "").trim()}_media.$ext"

            fun headersFor(auth: String) = mapOf(
                "Content-Auth" to auth,
                "Content-License" to license,
                "User-Agent" to cfg.uaCdn,
                "App" to cfg.appId,
                "App-Version" to cfg.apkVersion,
            )

            val primaryCdn = cdns[0]
            val primaryUrl = primaryCdn.bases[0] + pathSuffix
            val backups = ArrayList<BackupSource>()
            for (ci in cdns.indices) {
                val cdn = cdns[ci]
                for (bi in cdn.bases.indices) {
                    if (ci == 0 && bi == 0) continue
                    backups.add(BackupSource(url = cdn.bases[bi] + pathSuffix, headers = headersFor(cdn.auth)))
                }
            }

            val dur = durationSeconds(
                chosen.optString("duration", "")
                    .ifEmpty { entry.episode.optString("duration", "") }
                    .ifEmpty { entry.play.optString("duration", "") }
            )
            ResolvedStream(
                url = primaryUrl,
                mime = if (ext == "ts") "video/mp2t" else "video/mp4",
                codec = chosen.optString("encodeFormat", "").trim().uppercase(),
                quality = chosen.optString("quality", "").trim(),
                duration = dur,
                selectedTrack = trackSummary(chosen, chosenIdx),
                availableTracks = ranked.mapIndexed { i, t -> trackSummary(t, i) },
                trackIndex = chosenIdx,
                audio = chosen.optString("audioInfo", "").trim(),
                headers = headersFor(primaryCdn.auth),
                backupUrls = backups,
                subtitles = subtitleList(entry.episode),
                name = entry.play.optString("name", ""),
                isHls = false,
            )
        } catch (portalErr: Throwable) {
            rescueResolveWithMovieZone(contentId, seriesContentId, options, portalErr)
        }
    }

    private suspend fun rescueResolveWithMovieZone(
        contentId: String,
        seriesContentId: String?,
        options: ResolveOptions,
        originalErr: Throwable,
    ): ResolvedStream {
        val cached = itemCache[contentId] ?: seriesContentId?.let { itemCache[it] }
        val rawTitle = (cached?.title?.ifEmpty { cached.alias } ?: options.title)
            .replace(Regex("""\s*\(\d{4}\)\s*"""), "")
            .trim()
        if (rawTitle.isEmpty()) throw originalErr

        return try {
            val found = movieZone.search(rawTitle, 1).items.firstOrNull() ?: throw originalErr
            if (found.type == "teleplay" || found.kind == "serie") {
                val det = movieZone.detail(found.id)
                val targetEpNum = options.episodeNumber.takeIf { it > 0 } ?: 1
                val ep = det.episodes.firstOrNull { it.number == targetEpNum } ?: det.episodes.firstOrNull()
                if (ep != null) {
                    movieZone.resolve(ep.id, found.id)
                } else {
                    movieZone.resolve(found.id, null)
                }
            } else {
                movieZone.resolve(found.id, null)
            }
        } catch (_: Throwable) {
            throw originalErr
        }
    }

    override suspend fun categories(): List<LiveCategory> {
        if (liveCategoriesCache.isNotEmpty()) return liveCategoriesCache
        sessionManager.ensureSession()
        val resp = sessionManager.callPortal(
            "getNextColumns",
            JSONObject()
                .put("columnCode", "masnew_live")
                .put("pageNum", 1)
                .put("pageSize", 200)
                .put("version", ""),
            urgent = true,
        )
        val rec = resp.optJSONArray("recommendList") ?: JSONArray()
        val list = ArrayList<LiveCategory>()
        for (i in 0 until rec.length()) {
            val obj = rec.optJSONObject(i) ?: continue
            val cid = obj.optLong("columnId", 0L)
            if (cid == 0L) continue
            list.add(
                LiveCategory(
                    id = cid,
                    name = firstNonBlank(obj, "name", "title", "alias").ifEmpty { "Categoría ${i + 1}" },
                    code = obj.optString("code", ""),
                )
            )
        }
        liveCategoriesCache = list
        return list
    }

    override suspend fun channels(columnId: Long?, pageNum: Int, pageSize: Int): LiveChannelsPage {
        val cid = columnId ?: DEFAULT_LIVE_COLUMN
        val page = pageNum.coerceAtLeast(1)
        val size = pageSize.coerceIn(1, 250)
        val key = "$cid:$page:$size"
        val now = System.currentTimeMillis()
        val cached = liveListCache[key]

        if (cached != null && cached.channels.isNotEmpty() && now - cached.at < LIVE_FRESH_TTL_MS) {
            return LiveChannelsPage(cached.channels, page, cached.hasMore)
        }
        if (cached != null && cached.channels.isNotEmpty() && now - cached.at < SWR_STALE_TTL_MS) {
            swrLiveHits.incrementAndGet()
            if (liveRefreshing.add(key)) {
                swrLiveRefreshes.incrementAndGet()
                bgScope.launch {
                    try {
                        fetchLiveFresh(cid, page, size)
                    } catch (_: Throwable) {
                    } finally {
                        liveRefreshing.remove(key)
                    }
                }
            }
            return LiveChannelsPage(cached.channels, page, cached.hasMore)
        }

        return fetchLiveFresh(cid, page, size)
    }

    private suspend fun fetchLiveFresh(columnId: Long, page: Int, pageSize: Int): LiveChannelsPage {
        sessionManager.ensureSession()
        val resp = sessionManager.callPortal(
            "v6/getLiveData",
            JSONObject()
                .put("columnId", columnId)
                .put("dataVersion", "")
                .put("pageSize", pageSize)
                .put("pageNum", page)
                .put("expireTimeStr", ""),
        )
        val arr = resp.optJSONArray("channelList") ?: JSONArray()
        val seen = HashSet<String>()
        val channels = ArrayList<LiveChannel>()
        for (i in 0 until arr.length()) {
            val u = arr.optJSONObject(i) ?: continue
            val code = u.optString("channelCode", "").trim()
            if (code.isEmpty() || !seen.add(code)) continue
            var logo = u.optString("posterUrl", "").trim()
            if (logo.isEmpty()) {
                logo = u.optJSONArray("posterList")?.optJSONObject(0)?.optString("fileUrl", "").orEmpty()
            }
            val ch = LiveChannel(
                channelCode = code,
                index = u.optInt("channelNumber", channels.size + 1),
                name = firstNonBlank(u, "name", "alias").ifEmpty { "Canal ${channels.size + 1}" },
                logo = logo,
                uhd = u.optString("quality", "") == "3",
                fav = u.optBoolean("isFav", false),
            )
            channels.add(ch)
            liveChannelCache[code] = ch
        }
        val hasMore = arr.length() >= pageSize
        if (channels.isNotEmpty()) {
            val key = "$columnId:$page:$pageSize"
            liveListCache[key] = LiveListEntry(System.currentTimeMillis(), channels, hasMore)
            pruneMap(liveListCache, 30) { it.at }
            saveSwrCacheAsync()
        }
        return LiveChannelsPage(channels, page, hasMore)
    }

    override suspend fun resolveLive(channelCode: String, force: Boolean): LiveStreamResult {
        val code = channelCode.trim()
        if (code.isEmpty()) throw IllegalArgumentException("channelCode requerido")
        val now = System.currentTimeMillis()
        if (!force) {
            liveResolveCache[code]?.takeIf { now - it.at < LIVE_RESOLVE_CACHE_MS }?.let {
                return it.stream
            }
        }

        carriedLiveSeed?.let { (at, seed) ->
            val cur = sessionManager.current()
            if (now - at < 3_600_000L && (!cur.usesSeed || cur.seed?.identity() != seed.identity())) {
                sessionManager.adoptSeed(seed)
            }
        }

        val rot = liveRotations.getOrPut(code) { RotationState() }
        sessionManager.current().takeIf { it.usesSeed }?.seed?.let { rot.tried.add(it.identity()) }
        sessionManager.ensureSession()

        val addr = resolveLiveAddressWithRotation(code, rot)
        val playCode = addr.optString("playCode", "").ifEmpty { code }
        val license = addr.optString("license", "").trim()
        if (license.isEmpty()) throw IllegalStateException("el portal no devolvió licencia para el canal")

        val slb = getSlbLive()
        val cdns = liveCdnsOf(slb)
        if (cdns.isEmpty()) throw IllegalStateException("CDN de vivo vacía")

        val primary = cdns[0]
        val streamUrl = "http://${primary.cflHost}/live/$playCode.m3u8"
        val token = TOKEN_PARAM_RE.find(primary.authBase)?.groupValues?.get(1).orEmpty()
        val startMoment = System.currentTimeMillis()
        val sign2 = LiveStreamSigner.signO3(token, startMoment)
        val contentAuth = "${primary.authBase}&sign2_method=sign_o3&instance=0&start_moment=$startMoment&sign2=$sign2"
        val backups = cdns.drop(1).map { "http://${it.cflHost}/live/$playCode.m3u8" }

        val result = LiveStreamResult(
            url = streamUrl,
            backupUrls = backups,
            mime = "application/x-mpegurl",
            headers = mapOf(
                "Content-Auth" to contentAuth,
                "Content-License" to license,
                "User-Agent" to PortalConfigStore.DEFAULT_UA_CDN,
                "App" to PortalConfigStore.DEFAULT_APP_ID,
                "App-Version" to "49902",
                "X-Buffer" to "0",
            ),
            name = addr.optString("name", "").ifEmpty { channelName(code) },
            isHls = true,
        )
        liveResolveCache[code] = LiveResolveEntry(System.currentTimeMillis(), result)
        pruneMap(liveResolveCache, 40) { it.at }
        return result
    }

    private suspend fun resolveLiveAddressWithRotation(code: String, rot: RotationState): JSONObject {
        val beans = listOf(
            JSONObject().put("channelCode", code).put("type", "1"),
            JSONObject().put("channelCode", code).put("columnId", DEFAULT_LIVE_COLUMN.toString()).put("type", "1"),
            JSONObject().put("channelCode", code).put("columnId", 0).put("type", "1"),
        )
        var tries = 0
        while (true) {
            var lastErr: Throwable? = null
            var resp: JSONObject? = null
            for (bean in beans) {
                try {
                    resp = sessionManager.callPortal("v4/startPlayLive", bean, urgent = true)
                    break
                } catch (e: Throwable) {
                    lastErr = e
                    val isBlocked = (e as? PortalApiException)?.portalCode == "portal200001"
                    if (isBlocked) break
                }
            }
            if (resp != null) {
                val list = resp.optJSONArray("liveAddressList") ?: JSONArray()
                var chosen: JSONObject? = null
                for (i in 0 until list.length()) {
                    val item = list.optJSONObject(i) ?: continue
                    if (item.optString("playCode").isNotEmpty() && item.optString("license").isNotEmpty()) {
                        chosen = item
                        break
                    }
                }
                if (chosen == null && list.length() > 0) chosen = list.optJSONObject(0)
                if (chosen != null && chosen.optString("license").isNotEmpty()) {
                    sessionManager.current().takeIf { it.usesSeed }?.seed?.let {
                        carriedLiveSeed = System.currentTimeMillis() to it
                    }
                    liveRotations.remove(code)
                    return chosen
                }
                throw IllegalStateException("el portal no devolvió licencia para el canal")
            }

            if (rot.attempt < 3) {
                rot.attempt++
                val picked = seedStore.pickSeed(rot.tried)
                if (picked != null) {
                    rot.tried.add(picked.identity())
                    sessionManager.adoptSeed(picked)
                    tries++
                    continue
                }
            }
            if (!sessionManager.current().isShared) {
                try {
                    sessionManager.loginSharedAccount()
                    tries++
                    continue
                } catch (_: Throwable) {
                    throw lastErr ?: IllegalStateException("no se pudo resolver canal")
                }
            }
            if (tries >= 2) throw lastErr ?: IllegalStateException("no se pudo resolver canal")
            sessionManager.resetAfterLiveFailure()
            sessionManager.ensureSession()
            tries++
        }
    }

    override suspend fun fetchM3u(url: String): List<M3uChannel> = withContext(Dispatchers.IO) {
        if (url.isBlank()) throw IllegalArgumentException("URL de addon requerida")
        m3uCache[url]?.takeIf { System.currentTimeMillis() - it.at < M3U_CACHE_TTL_MS }?.let {
            return@withContext it.channels
        }
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", "Mozilla/5.0 (SmartHub; SMART-TV; U; Linux/SmartTV) AppleWebKit/538.1+ (KHTML, like Gecko) Safari/538.1+")
            .build()
        m3uClient.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code} al descargar addon")
            val body = resp.body?.string().orEmpty()
            val parsed = M3uParser.parse(body)
            m3uCache[url] = M3uEntry(System.currentTimeMillis(), parsed)
            pruneMap(m3uCache, 3) { it.at }
            parsed
        }
    }

    private suspend fun loadPlay(contentId: String, seriesContentId: String): PlayEntry {
        val id = contentId.trim()
        if (id.isEmpty()) throw IllegalArgumentException("falta contentId")
        val key = "$id:${seriesContentId.trim()}"
        playCache[key]?.takeIf { System.currentTimeMillis() < it.at + PLAY_TTL_MS }?.let { return it }

        var lastErr: Throwable? = null
        for (attempt in 1..3) {
            try {
                sessionManager.ensureSession()
                val resp = sessionManager.callPortal(
                    "v10/startPlayVOD",
                    JSONObject()
                        .put("contentId", id)
                        .put("seriesContentId", seriesContentId.trim())
                        .put("startTime", 0)
                        .put("type", "1")
                        .put("columnId", 0)
                        .put("authType", ""),
                    urgent = true,
                )
                val ep = resp.optJSONArray("episodeList")?.optJSONObject(0)
                val tracks = if (ep != null) collectTracks(ep) else emptyList()
                if (ep == null || tracks.isEmpty()) {
                    if (attempt < 2) {
                        delay(600L)
                        continue
                    }
                    throw IllegalStateException("el portal no devolvió pistas de vídeo")
                }
                val entry = PlayEntry(System.currentTimeMillis(), resp, ep, tracks)
                playCache[key] = entry
                pruneMap(playCache, 12) { it.at }
                return entry
            } catch (t: Throwable) {
                lastErr = t
                if (attempt < 3 && PLAY_RETRY_RE.containsMatchIn(t.message.orEmpty())) {
                    delay(600L * attempt)
                } else {
                    break
                }
            }
        }
        throw lastErr ?: IllegalStateException("el portal no devolvió pistas de vídeo")
    }

    private suspend fun getSlb(): JSONObject {
        slbCache?.takeIf { System.currentTimeMillis() < it.at + SLB_TTL_MS }?.let { return it.slb }
        val resp = getSlbLive()
        if (vodCdns(resp).isEmpty()) throw IllegalStateException("el portal no expuso CDN de vod libre")
        slbCache = SlbEntry(System.currentTimeMillis(), resp)
        return resp
    }

    private suspend fun getSlbLive(): JSONObject {
        val bean = JSONObject()
            .put("hasPay", "0")
            .put("userIdentity", "1")
            .put("type", "merge")
            .put("appVer", configStore.snapshot().apkVersion)
            .put("lang", "es")
            .put("encMediaSupported", 1)
            .put("liveCodeList", JSONArray().put("masnew_live"))
            .put("appParams", "")
            .put("reserve1", PortalConfigStore.FIXED_RESERVE1)
            .put("pipFlag", "0")

        var lastErr: Throwable? = null
        for (path in listOf("v15/getSlbInfo", "v14/getSlbInfo")) {
            try {
                return sessionManager.callPortal(path, bean, urgent = true)
            } catch (t: Throwable) {
                lastErr = t
            }
        }
        throw lastErr ?: IllegalStateException("el portal no expuso CDN")
    }

    private fun vodCdns(slb: JSONObject): List<VodCdn> {
        val list = slb.optJSONArray("cdn_list") ?: return emptyList()
        val out = ArrayList<VodCdn>()
        fun collect(preferCfl: Boolean) {
            for (i in 0 until list.length()) {
                val cdn = list.optJSONObject(i) ?: continue
                if (cdn.optString("tag").trim() != "vod") continue
                val urls = cdn.optJSONArray("url_list") ?: continue
                for (j in 0 until urls.length()) {
                    val uObj = urls.optJSONObject(j) ?: continue
                    val auth = uObj.optString("url", "").trim()
                    if (auth.isEmpty()) continue
                    val tag = uObj.optString("tag", "").trim()
                    val isFree = tag == "free" || auth.contains("tag=free")
                    val isCfl = uObj.optString("sign_type", "").trim() == "cfl" || auth.contains("sign_type=cfl")
                    if ((preferCfl && isCfl && tag == "free") || (!preferCfl && isFree)) {
                        val bases = ArrayList<String>()
                        val main = withScheme(cdn.optString("main_addr", ""))
                        if (main.isNotEmpty()) bases.add(main)
                        val spared = cdn.optString("spared_addr", "").trim()
                        if (spared.isNotEmpty()) {
                            val sUrl = withScheme(spared)
                            if (!bases.contains(sUrl)) bases.add(sUrl)
                        }
                        if (bases.isNotEmpty()) out.add(VodCdn(bases, auth))
                        break
                    }
                }
            }
        }
        collect(preferCfl = true)
        if (out.isEmpty()) collect(preferCfl = false)
        return out
    }

    private fun liveCdnsOf(slb: JSONObject): List<LiveCdn> {
        val list = slb.optJSONArray("cdn_list") ?: return emptyList()
        val out = ArrayList<LiveCdn>()
        val seen = HashSet<String>()
        fun addHost(raw: String, auth: String) {
            val h = bareHost(raw)
            if (h.isNotEmpty() && seen.add(h)) out.add(LiveCdn(h, auth))
        }
        for (pass in 0..1) {
            for (i in 0 until list.length()) {
                val cdn = list.optJSONObject(i) ?: continue
                if (cdn.optString("tag") != "live") continue
                val urls = cdn.optJSONArray("url_list") ?: continue
                for (j in 0 until urls.length()) {
                    val uObj = urls.optJSONObject(j) ?: continue
                    val auth = uObj.optString("url", "")
                    val match = if (pass == 0) {
                        uObj.optString("sign_type") == "cfl" || auth.contains("sign_type=cfl")
                    } else {
                        auth.contains("token=")
                    }
                    if (match) {
                        addHost(cdn.optString("main_addr", ""), auth)
                        val spared = cdn.optString("spared_addr", "")
                        if (spared.isNotEmpty()) addHost(spared, auth)
                    }
                }
            }
        }
        return out
    }

    private fun collectTracks(episode: JSONObject): List<JSONObject> {
        val groups = episode.optJSONArray("totalMovieList") ?: return emptyList()
        val out = ArrayList<JSONObject>()
        for (i in 0 until groups.length()) {
            val movies = groups.optJSONObject(i)?.optJSONArray("movieList") ?: continue
            for (j in 0 until movies.length()) {
                val m = movies.optJSONObject(j) ?: continue
                if (m.optString("contentId", "").isNotBlank()) out.add(m)
            }
        }
        return out.sortedBy { mediaScore(it) + audioTrackPenalty(it) }
    }

    private fun trackScore(t: JSONObject, qPref: String, hevcOk: Boolean, uhdOk: Boolean): Double {
        val h = trackHeight(t)
        val tier = when {
            qPref == "2160" || (qPref == "auto" && uhdOk) -> when {
                h >= 2000 -> 1; h >= 1000 -> 2; h >= 700 -> 3; else -> 4
            }
            qPref == "720" -> when {
                h in 700..999 -> 1; h in 1000..1999 -> 3; h < 700 -> 2; else -> 4
            }
            else -> when {
                h in 1000..1999 -> 1; h in 700..999 -> 2; h < 700 -> 3; else -> 4
            }
        }
        var score = mediaScore(t) + 1000.0 * tier + audioTrackPenalty(t)
        val codec = t.optString("encodeFormat", "").lowercase().replace(Regex("[^a-z0-9]"), "")
        if (!uhdOk && h >= 2000) score += 8000.0
        if (!hevcOk && BAD_CODEC_RE.containsMatchIn(codec)) score += 4000.0
        return score
    }

    private fun mediaScore(t: JSONObject): Double {
        val codec = t.optString("encodeFormat", "").lowercase().replace(Regex("[^a-z0-9]"), "")
        val fmt = t.optString("videoFormat", "").lowercase()
        val isAvc = codec.contains("h264") || codec.contains("avc")
        val isHevc = codec.contains("h265") || codec.contains("hevc")
        var s = when {
            isAvc -> 0.0
            isHevc -> 80.0
            else -> 160.0
        }
        if (HIGH_COST_CODEC_RE.containsMatchIn(codec)) s += 500.0
        if (fmt != "mp4") s += 2000.0
        val fps = fieldNumber(firstNonBlank(t, "frameRate", "fps", "videoFps"))
        if (fps > 30.0) s += 300.0 + fps
        val bitrate = trackBitrateKbps(t)
        if (bitrate > 9000.0) s += 250.0 else if (bitrate > 6500.0) s += 80.0
        return s
    }

    private fun audioTrackPenalty(t: JSONObject): Double {
        val audio = firstNonBlank(t, "audioInfo", "audio", "language").lowercase()
        if (audio.isEmpty()) return 0.0
        return when {
            LATAM_RE.containsMatchIn(audio) -> 0.0
            SPANISH_RE.containsMatchIn(audio) -> if (SPAIN_RE.containsMatchIn(audio)) 400.0 else 50.0
            ENGLISH_RE.containsMatchIn(audio) -> 250.0
            PORTUGUESE_RE.containsMatchIn(audio) -> 1500.0
            else -> 300.0
        }
    }

    private fun trackSummary(t: JSONObject, index: Int): MediaTrack = MediaTrack(
        codec = t.optString("encodeFormat", "").trim().uppercase(),
        format = t.optString("videoFormat", "").trim().lowercase(),
        quality = t.optString("quality", "").trim(),
        height = trackHeight(t),
        bitrateKbps = trackBitrateKbps(t),
        frameRate = fieldNumber(firstNonBlank(t, "frameRate", "fps", "videoFps")),
        index = index,
        audio = t.optString("audioInfo", "").trim(),
    )

    private fun trackHeight(t: JSONObject): Int {
        val direct = fieldNumber(firstNonBlank(t, "videoHeight", "height", "pixelHeight")).toInt()
        if (direct > 0) return direct
        val res = firstNonBlank(t, "resolution", "videoResolution", "quality").lowercase()
        RES_RE.find(res)?.groupValues?.get(1)?.toIntOrNull()?.let { return it }
        return when {
            res.contains("4k") || res.contains("uhd") || res.contains("2160") -> 2160
            res.contains("1440") -> 1440
            res.contains("1080") || res.contains("fhd") -> 1080
            res.contains("720") || res.contains("hd") -> 720
            res.contains("480") || res.contains("sd") -> 480
            else -> 0
        }
    }

    private fun trackBitrateKbps(t: JSONObject): Double {
        val raw = firstNonBlank(t, "videoBitrate", "videoBitRate", "bitrate", "bitRate", "rate")
        val num = fieldNumber(raw)
        val lower = raw.lowercase()
        return when {
            lower.contains("mbps") || lower.endsWith("m") -> num * 1000.0
            num > 10_000.0 -> num / 1000.0
            else -> num
        }
    }

    private fun durationSeconds(raw: String): Double {
        val t = raw.trim()
        if (t.isEmpty()) return 0.0
        if (HMS_RE.matches(t)) {
            val parts = t.split(':')
            return parts[0].toInt() * 3600.0 + parts[1].toInt() * 60.0 + parts[2].toInt()
        }
        val n = fieldNumber(t)
        return if (n > 100_000.0) n / 1000.0 else n
    }

    private fun subtitleList(episode: JSONObject): List<SubtitleTrack> {
        val arr = episode.optJSONArray("subtitleList") ?: return emptyList()
        val out = ArrayList<SubtitleTrack>()
        for (i in 0 until arr.length()) {
            if (out.size >= 30) break
            val sub = arr.optJSONObject(i) ?: continue
            val file = sub.optJSONArray("file")?.optJSONObject(0) ?: continue
            val url = file.optString("url", "").trim()
            if (url.isNotEmpty()) {
                out.add(
                    SubtitleTrack(
                        lang = sub.optString("language", "").trim(),
                        url = url,
                        format = file.optString("fileType", "srt").trim().ifEmpty { "srt" },
                    )
                )
            }
        }
        return out
    }

    private fun itemsFromTree(resp: JSONObject, root: String): List<CatalogItem> {
        val list = resp.optJSONArray("recommendList") ?: return emptyList()
        val cat = PortalConfigStore.ROOT_CATEGORY[root].orEmpty()
        val out = ArrayList<CatalogItem>()
        for (i in 0 until list.length()) {
            val group = list.optJSONObject(i) ?: continue
            val rowName = group.optString("name", "")
            val assets = group.optJSONArray("assetList") ?: continue
            for (j in 0 until assets.length()) {
                val base = itemFromAsset(assets.optJSONObject(j), cat, null) ?: continue
                val adjustedCat = if (
                    root == "free" &&
                    rowName.contains("free.kids", ignoreCase = true) &&
                    !base.category.contains("infantil")
                ) "${base.category},infantil" else base.category
                val item = base.copy(row = rowName, category = adjustedCat)
                out.add(item)
                remember(item)
            }
        }
        return out
    }

    private fun itemFromAsset(asset: JSONObject?, category: String, kindOverride: String?): CatalogItem? {
        if (asset == null) return null
        val id = asset.optString("contentId", "").trim()
        if (id.isEmpty()) return null
        val progType = asset.optString("programType", "").trim().ifEmpty { "movie" }
        val volCount = asset.optInt("volumnCount", asset.optInt("volumeCount", 0))
        val isSeries = progType == "teleplay" || progType == "series" || volCount > 1
        val releaseDate = firstNonBlank(asset, "releaseTime", "releaseDate")
        val year = if (releaseDate.length >= 4) releaseDate.substring(0, 4) else "—"
        val genres = asset.optString("tags", "")
            .split(',')
            .map { it.trim() }
            .filter { it.isNotEmpty() }

        val icon = imageOf(asset, "icon")
        val poster = imageOf(asset, "poster")
        val stage = imageOf(asset, "stage")

        return CatalogItem(
            id = id,
            title = firstNonBlank(asset, "name", "title"),
            category = category,
            kind = kindOverride ?: if (isSeries) "serie" else "película",
            score = asset.optString("score", "").ifEmpty { "—" },
            year = year,
            duration = asset.optString("duration", ""),
            genres = genres,
            director = asset.optString("director", ""),
            actors = firstNonBlank(asset, "actorDisplay", "actors"),
            synopsis = firstNonBlank(asset, "description", "synopsis"),
            poster = icon.ifEmpty { poster },
            landscape = poster.ifEmpty { stage },
            backdrop = stage.ifEmpty { poster },
            type = if (isSeries) "teleplay" else progType,
            alias = asset.optString("alias", ""),
            country = firstNonBlank(asset, "originalCountry", "country"),
            releaseDate = releaseDate,
            tagline = firstNonBlank(asset, "viewPoint", "tagline"),
            volumeCount = volCount,
            updateCount = asset.optInt("updateCount", 0),
            moreAudio = asset.optInt("moreAudio", 0),
            moreSubtitle = asset.optInt("moreSubtitle", 0),
            portal = true,
            cachedAt = System.currentTimeMillis(),
        )
    }

    private fun imageOf(asset: JSONObject, fileType: String): String {
        val list = asset.optJSONArray("posterList")
        if (list != null) {
            for (i in 0 until list.length()) {
                val p = list.optJSONObject(i) ?: continue
                if (p.optString("fileType") == fileType) {
                    val u = p.optString("fileUrl", "").trim()
                    if (u.isNotEmpty()) return u
                }
            }
        }
        return when (fileType) {
            "icon" -> firstNonBlank(asset, "iconUrl", "icon", "coverUrl", "cover", "posterUrl", "poster", "imageUrl", "image")
            "poster" -> firstNonBlank(asset, "posterUrl", "poster", "coverUrl", "cover", "iconUrl", "icon", "imageUrl", "image")
            "stage" -> firstNonBlank(asset, "backdropUrl", "backdrop", "landscapeUrl", "landscape", "wideImage", "bannerImage")
            else -> ""
        }
    }

    private fun remember(item: CatalogItem) {
        if (item.id.isNotEmpty()) {
            itemCache[item.id] = item
            pruneMap(itemCache, 300) { it.cachedAt }
        }
    }

    private fun <T> pruneMap(map: ConcurrentHashMap<String, T>, maxEntries: Int, timeOf: (T) -> Long) {
        if (map.size <= maxEntries) return
        val victims = map.entries.sortedBy { timeOf(it.value) }.take(map.size - maxEntries)
        for (v in victims) map.remove(v.key)
    }

    private fun withScheme(raw: String): String {
        val t = raw.trim().trimEnd('/')
        if (t.isEmpty()) return ""
        val upgraded = t.replaceFirst(Regex("^http://", RegexOption.IGNORE_CASE), "https://")
        return if (upgraded.startsWith("https://")) upgraded else "https://$upgraded"
    }

    private fun bareHost(raw: String): String = raw
        .removePrefix("https://")
        .removePrefix("http://")
        .substringBefore('/')

    private fun firstNonBlank(obj: JSONObject, vararg keys: String): String {
        for (k in keys) {
            val v = obj.optString(k, "").trim()
            if (v.isNotEmpty()) return v
        }
        return ""
    }

    private fun fieldNumber(raw: String): Double =
        NUM_RE.find(raw)?.groupValues?.get(1)?.toDoubleOrNull() ?: 0.0

    private fun saveSwrCacheAsync() {
        bgScope.launch {
            delay(1200L)
            val now = System.currentTimeMillis()
            val root = JSONObject().put("savedAt", now)
            val treeObj = JSONObject()
            for ((k, v) in treeCache) {
                if (v.items.isNotEmpty() && now - v.at < SWR_STALE_TTL_MS) {
                    treeObj.put(
                        k,
                        JSONObject().put("at", v.at).put("items", JSONArray().apply {
                            for (it in v.items) put(it.toJson())
                        })
                    )
                }
            }
            val liveObj = JSONObject()
            for ((k, v) in liveListCache) {
                if (v.channels.isNotEmpty() && now - v.at < SWR_STALE_TTL_MS) {
                    liveObj.put(
                        k,
                        JSONObject()
                            .put("at", v.at)
                            .put("hasMore", v.hasMore)
                            .put("channels", JSONArray().apply {
                                for (ch in v.channels) put(ch.toJson())
                            })
                    )
                }
            }
            root.put("tree", treeObj).put("live", liveObj)
            if (fileStore.writeObject(SWR_FILE, root)) {
                swrSavedAt.set(now)
            }
        }
    }

    private fun loadSwrCache() {
        val obj = fileStore.readObject(SWR_FILE) ?: return
        val now = System.currentTimeMillis()
        obj.optJSONObject("tree")?.let { treeObj ->
            val keys = treeObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val e = treeObj.optJSONObject(k) ?: continue
                val at = e.optLong("at", 0L)
                if (now - at >= SWR_STALE_TTL_MS) continue
                val arr = e.optJSONArray("items") ?: continue
                val items = (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.let(::catalogItemFromJson) }
                if (items.isNotEmpty()) treeCache[k] = TreeEntry(at, items)
            }
        }
        obj.optJSONObject("live")?.let { liveObj ->
            val keys = liveObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val e = liveObj.optJSONObject(k) ?: continue
                val at = e.optLong("at", 0L)
                if (now - at >= SWR_STALE_TTL_MS) continue
                val arr = e.optJSONArray("channels") ?: continue
                val channels = (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.let(::liveChannelFromJson) }
                if (channels.isNotEmpty()) {
                    liveListCache[k] = LiveListEntry(at, channels, e.optBoolean("hasMore", false))
                    for (ch in channels) liveChannelCache[ch.channelCode] = ch
                }
            }
        }
        swrSavedAt.set(obj.optLong("savedAt", 0L))
    }

    companion object {
        private const val SWR_FILE = "jixen-swr-cache.json"
        private const val DEFAULT_LIVE_COLUMN = 76182L
        private const val TREE_TTL_MS = 600_000L
        private const val SEARCH_TTL_MS = 180_000L
        private const val SLB_TTL_MS = 300_000L
        private const val PLAY_TTL_MS = 60_000L
        private const val LIVE_FRESH_TTL_MS = 300_000L
        private const val LIVE_RESOLVE_CACHE_MS = 120_000L
        private const val SWR_STALE_TTL_MS = 86_400_000L
        private const val M3U_CACHE_TTL_MS = 3_600_000L
        private const val HOME_RACE_MS = 12_000L

        private val ROOT_SEEDS = mapOf(
            "movies" to listOf("2026" to "Novedades 2026", "2025" to "Novedades 2025", "disney" to "Disney Movie", "marvel" to "Colección de Marvel"),
            "series" to listOf("disney" to "Disney Series", "netflix" to "Netflix Series", "hbo" to "Series HBO"),
            "kids" to listOf("disney" to "Disney Movie", "animacion" to "Película de Animación"),
            "anime" to listOf("anime" to "Anime Asiático", "naruto" to "Serie de Anime"),
            "featured" to listOf("2026" to "Novedades 2026", "2025" to "Novedades 2025"),
        )

        private val NUM_RE = Regex("""(\d+(?:\.\d+)?)""")
        private val RES_RE = Regex("""\d{3,4}\s*[x×]\s*(\d{3,4})""")
        private val HMS_RE = Regex("""^\d{1,2}:\d{2}:\d{2}$""")
        private val TOKEN_PARAM_RE = Regex("""token=([0-9a-fA-F]{32})""")
        private val PLAY_RETRY_RE = Regex("""no respondi[oó]|timeout|cerrada|ECONN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|socket|no JSON|descifrar""", RegexOption.IGNORE_CASE)
        private val HIGH_COST_CODEC_RE = Regex("""av1|vp9|10bit|hdr""")
        private val BAD_CODEC_RE = Regex("""h265|hevc|av1|vp9|10bit|hdr""")
        private val LATAM_RE = Regex("""latino|latam|419|\b(?:mx|co|ar|cl|pe|ve|ec|uy|py|bo|do|pr)\b|am[eé]rica latina""")
        private val SPANISH_RE = Regex("""^(?:es|spa|esp)\b|español|spanish""")
        private val SPAIN_RE = Regex("""españa|espana|castellano|\bes\b""")
        private val ENGLISH_RE = Regex("""^(?:en|eng|ing)\b|english|ingl[eé]s""")
        private val PORTUGUESE_RE = Regex("""^(?:pt|por|bra)\b|portugu[eé]s|brasil|brazil""")

        fun CatalogItem.toJson(): JSONObject = JSONObject()
            .put("id", id)
            .put("title", title)
            .put("name", name)
            .put("category", category)
            .put("kind", kind)
            .put("score", score)
            .put("year", year)
            .put("duration", duration)
            .put("genres", JSONArray(genres))
            .put("director", director)
            .put("actors", actors)
            .put("synopsis", synopsis)
            .put("poster", poster)
            .put("landscape", landscape)
            .put("backdrop", backdrop)
            .put("type", type)
            .put("alias", alias)
            .put("country", country)
            .put("releaseDate", releaseDate)
            .put("tagline", tagline)
            .put("volumeCount", volumeCount)
            .put("updateCount", updateCount)
            .put("moreAudio", moreAudio)
            .put("moreSubtitle", moreSubtitle)
            .put("row", row)
            .put("streamUrl", streamUrl)
            .put("portal", portal)
            .apply { if (source.isNotEmpty()) put("source", source) }

        fun LiveChannel.toJson(): JSONObject = JSONObject()
            .put("channelCode", channelCode)
            .put("index", index)
            .put("name", name)
            .put("logo", logo)
            .put("uhd", uhd)
            .put("fav", fav)
            .put("now", now)
            .put("next", next)
            .put("time", time)
            .apply {
                if (group.isNotEmpty()) put("group", group)
                if (isAddon) put("isAddon", true)
                if (streamUrl.isNotEmpty()) put("streamUrl", streamUrl)
            }

        private fun catalogItemFromJson(o: JSONObject): CatalogItem {
            val gArr = o.optJSONArray("genres")
            val genres = if (gArr != null) (0 until gArr.length()).map { gArr.optString(it) } else emptyList()
            return CatalogItem(
                id = o.optString("id"),
                title = o.optString("title"),
                name = o.optString("name", o.optString("title")),
                category = o.optString("category"),
                kind = o.optString("kind", "película"),
                score = o.optString("score", "—"),
                year = o.optString("year", "—"),
                duration = o.optString("duration"),
                genres = genres,
                director = o.optString("director"),
                actors = o.optString("actors"),
                synopsis = o.optString("synopsis"),
                poster = o.optString("poster"),
                landscape = o.optString("landscape"),
                backdrop = o.optString("backdrop"),
                type = o.optString("type", "movie"),
                alias = o.optString("alias"),
                country = o.optString("country"),
                releaseDate = o.optString("releaseDate"),
                tagline = o.optString("tagline"),
                volumeCount = o.optInt("volumeCount", 0),
                updateCount = o.optInt("updateCount", 0),
                moreAudio = o.optInt("moreAudio", 0),
                moreSubtitle = o.optInt("moreSubtitle", 0),
                row = o.optString("row"),
                streamUrl = o.optString("streamUrl"),
                portal = o.optBoolean("portal", true),
                source = o.optString("source"),
            )
        }

        private fun liveChannelFromJson(o: JSONObject) = LiveChannel(
            channelCode = o.optString("channelCode"),
            index = o.optInt("index", 1),
            name = o.optString("name"),
            logo = o.optString("logo"),
            uhd = o.optBoolean("uhd", false),
            fav = o.optBoolean("fav", false),
            now = o.optString("now", "En vivo"),
            next = o.optString("next"),
            time = o.optString("time"),
            group = o.optString("group"),
            isAddon = o.optBoolean("isAddon", false),
            streamUrl = o.optString("streamUrl"),
        )
    }
}
