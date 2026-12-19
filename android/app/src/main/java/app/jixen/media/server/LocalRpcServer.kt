package app.jixen.media.server

import android.os.Build
import android.util.Log
import app.jixen.media.BuildConfig
import app.jixen.media.data.config.PortalConfigStore
import app.jixen.media.data.config.SeedStore
import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.data.network.DohDnsResolver
import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.data.network.NetworkDiagnosticsRunner
import app.jixen.media.data.portal.PortalCatalogRepository
import app.jixen.media.data.portal.PortalCatalogRepository.Companion.toJson
import app.jixen.media.data.portal.TvPlusResolver
import app.jixen.media.domain.crypto.PortalCipher
import app.jixen.media.domain.model.ErrorEntry
import app.jixen.media.domain.model.PortalApiException
import app.jixen.media.domain.model.ResolveOptions
import app.jixen.media.domain.model.ResolvedStream
import app.jixen.media.domain.model.SubtitleTrack
import app.jixen.media.domain.repository.SessionRepository
import app.jixen.media.domain.security.OriginValidator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class LocalRpcServer(
    private val catalogRepo: PortalCatalogRepository,
    private val sessionRepo: SessionRepository,
    private val configStore: PortalConfigStore,
    private val seedStore: SeedStore,
    private val tvPlusResolver: TvPlusResolver,
    private val proxyServer: MediaProxyServer,
    private val httpFactory: HttpClientFactory,
    private val dnsResolver: DohDnsResolver,
    private val diagnosticsRunner: NetworkDiagnosticsRunner,
    private val errorRing: ErrorRingBuffer,
    private val port: Int = 18560,
) {
    private val running = AtomicBoolean(false)
    private val startTimeMs = System.currentTimeMillis()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val liveLogRing = ArrayDeque<JSONObject>()

    private var serverSocket: ServerSocket? = null
    private var workers: ExecutorService? = null

    fun start() {
        if (running.get()) return
        val socket = try {
            ServerSocket(port, 32, InetAddress.getLoopbackAddress())
        } catch (t: Throwable) {
            errorRing.record("rpc.bind", t)
            Log.e(TAG, "Unable to bind RPC bus on 127.0.0.1:$port", t)
            return
        }
        serverSocket = socket
        running.set(true)
        workers = Executors.newCachedThreadPool()

        Thread({
            while (running.get()) {
                try {
                    val client = socket.accept()
                    workers?.execute { handleClient(client) }
                } catch (_: Throwable) {
                    if (running.get()) Log.w(TAG, "RPC accept interrupted")
                }
            }
        }, "jixen-rpc-bus").apply {
            isDaemon = true
            start()
        }
        Log.i(TAG, "Native Kotlin RPC bus listening on http://127.0.0.1:$port")
    }

    fun stop() {
        running.set(false)
        try { serverSocket?.close() } catch (_: Throwable) {}
        serverSocket = null
        workers?.shutdownNow()
        workers = null
    }

    private fun handleClient(socket: Socket) {
        socket.use { sock ->
            try {
                sock.soTimeout = 35_000
                val input = BufferedInputStream(sock.getInputStream())
                val out = BufferedOutputStream(sock.getOutputStream())

                val reqLine = readLine(input) ?: return
                val headers = HashMap<String, String>()
                while (true) {
                    val line = readLine(input) ?: break
                    if (line.isEmpty()) break
                    val sep = line.indexOf(':')
                    if (sep > 0) {
                        headers[line.substring(0, sep).trim().lowercase(Locale.ROOT)] =
                            line.substring(sep + 1).trim()
                    }
                }

                val origin = headers["origin"].orEmpty()
                val allowOrigin = OriginValidator.corsOriginHeader(origin)

                if (origin.isNotEmpty() && !OriginValidator.isAllowed(origin)) {
                    sendJson(out, 403, allowOrigin, JSONObject().put("returnValue", false).put("errorText", "Origin not allowed"))
                    return
                }

                val parts = reqLine.split(" ")
                if (parts.size < 2) {
                    sendJson(out, 400, allowOrigin, JSONObject().put("returnValue", false).put("errorText", "Invalid request"))
                    return
                }
                val method = parts[0].uppercase(Locale.ROOT)
                val pathname = parts[1].substringBefore('?')

                if (method == "OPTIONS") {
                    val hdr = buildString {
                        append("HTTP/1.1 200 OK\r\n")
                        append("Access-Control-Allow-Origin: ").append(allowOrigin).append("\r\n")
                        append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n")
                        append("Access-Control-Allow-Headers: *\r\n")
                        append("Vary: Origin\r\n")
                        append("Content-Length: 0\r\n")
                        append("Connection: close\r\n\r\n")
                    }
                    out.write(hdr.toByteArray(Charsets.US_ASCII))
                    out.flush()
                    return
                }

                if (pathname == "/health") {
                    sendJson(
                        out,
                        200,
                        allowOrigin,
                        JSONObject()
                            .put("ok", true)
                            .put("service", SERVICE_ID)
                            .put("engine", "kotlin-native")
                            .put("commands", JSONArray(SUPPORTED_COMMANDS)),
                    )
                    return
                }

                val match = RPC_PATH_RE.matchEntire(pathname)
                if (match == null) {
                    sendJson(out, 404, allowOrigin, JSONObject().put("returnValue", false).put("errorText", "Unknown endpoint"))
                    return
                }

                val rpcMethod = match.groupValues[1]
                val contentLength = headers["content-length"]?.toIntOrNull()?.coerceIn(0, MAX_BODY_BYTES) ?: 0
                val rawBody = if (contentLength > 0) readExactly(input, contentLength).toString(Charsets.UTF_8) else ""
                val payload = try {
                    if (rawBody.isNotBlank()) JSONObject(rawBody) else JSONObject()
                } catch (_: Throwable) {
                    JSONObject()
                }

                val response = try {
                    runBlocking { dispatch(rpcMethod, payload) }
                } catch (e: Throwable) {
                    val msg = e.message ?: e.javaClass.simpleName
                    errorRing.record("rpc:$rpcMethod", msg)
                    val errCode = (e as? PortalApiException)?.portalCode ?: 1
                    JSONObject()
                        .put("returnValue", false)
                        .put("errorText", msg)
                        .put("errorCode", errCode)
                }

                sendJson(out, 200, allowOrigin, response)
            } catch (_: Throwable) {
            }
        }
    }

    private suspend fun dispatch(method: String, p: JSONObject): JSONObject = when (method) {
        "ping" -> handlePing()
        "keepAlive" -> JSONObject().put("returnValue", true).put("subscribed", false)
        "heartbeat" -> JSONObject()
            .put("returnValue", true)
            .put("alive", true)
            .put("proxyPort", proxyServer.port)
            .put("timestamp", System.currentTimeMillis())

        "setProxy" -> {
            val url = p.optString("url", "").trim()
            httpFactory.configureProxy(url)
            JSONObject()
                .put("returnValue", true)
                .put("proxy", httpFactory.describeProxy() ?: JSONObject.NULL)
        }

        "liveLog" -> handleLiveLog(p)

        "home" -> {
            val root = p.optString("root", "movies")
            val page = p.optInt("pageNum", 1).coerceAtLeast(1)
            val res = catalogRepo.home(root, page)
            JSONObject()
                .put("returnValue", true)
                .put("root", res.root)
                .put("pageNum", res.pageNum)
                .put("cached", res.cached)
                .put("stale", res.stale)
                .put("items", JSONArray().apply { for (it in res.items) put(it.toJson()) })
        }

        "search" -> {
            val query = p.optString("value", "")
            val page = p.optInt("pageNum", 1).coerceAtLeast(1)
            val res = catalogRepo.search(query, page)
            JSONObject()
                .put("returnValue", true)
                .put("total", res.total)
                .put("cached", res.cached)
                .put("items", JSONArray().apply { for (it in res.items) put(it.toJson()) })
        }

        "detail" -> {
            val id = p.optString("contentId", "")
            val det = catalogRepo.detail(id)
            JSONObject()
                .put("returnValue", true)
                .put("item", det.item.toJson())
                .put("episodes", JSONArray().apply {
                    for (ep in det.episodes) {
                        put(
                            JSONObject()
                                .put("id", ep.id)
                                .put("title", ep.title)
                                .put("name", ep.name)
                                .put("number", ep.number)
                                .put("duration", ep.duration)
                                .put("quality", ep.quality)
                                .put("picture", ep.picture)
                                .put("description", ep.description)
                                .apply { if (ep.seriesId.isNotEmpty()) put("seriesId", ep.seriesId) }
                        )
                    }
                })
                .put("seasons", JSONArray().apply {
                    if (det.seasons.isNotEmpty()) {
                        for (s in det.seasons) {
                            put(JSONObject().put("id", s.id).put("number", s.number))
                        }
                    } else {
                        for (num in det.seasonNumbers) put(num)
                    }
                })
        }

        "mediaInfo" -> {
            val info = catalogRepo.mediaInfo(
                p.optString("contentId", ""),
                p.optString("seriesContentId", "").ifEmpty { null },
            )
            proxyServer.start()
            JSONObject()
                .put("returnValue", true)
                .put("name", info.name)
                .put("audio", info.audio)
                .put("duration", info.duration)
                .put("subtitles", wrapSubtitles(info.subtitles))
                .put("tracks", JSONArray().apply {
                    for (t in info.tracks) put(trackJson(t))
                })
                .put("selected", trackJson(info.selected))
        }

        "resolve", "resolveSmooth" -> {
            val opts = ResolveOptions(
                trackIndex = if (p.has("trackIndex") && !p.isNull("trackIndex")) p.optInt("trackIndex") else null,
                quality = p.optString("quality", "auto"),
                hevc = if (p.has("hevc")) p.optBoolean("hevc", true) else true,
                uhd = p.optBoolean("uhd", false),
                title = p.optString("title", "").ifEmpty { p.optString("name", "") },
                episodeNumber = p.optInt("episodeNumber", p.optInt("episodeIndex", 0)),
            )
            val resolved = catalogRepo.resolveVod(
                p.optString("contentId", ""),
                p.optString("seriesContentId", "").ifEmpty { null },
                opts,
            )
            wrapResolvedStream(resolved)
        }

        "imageProxy" -> {
            val rawUrl = p.optString("url", "")
            if (!rawUrl.startsWith("http://", true) && !rawUrl.startsWith("https://", true)) {
                throw IllegalArgumentException("URL de imagen invalida")
            }
            proxyServer.start()
            JSONObject()
                .put("returnValue", true)
                .put("url", "${proxyServer.baseUrl()}/img/${PortalCipher.base64UrlEncode(rawUrl)}")
        }

        "liveCategories" -> {
            val cats = catalogRepo.categories()
            JSONObject()
                .put("returnValue", true)
                .put("categories", JSONArray().apply {
                    for (c in cats) {
                        put(JSONObject().put("id", c.id).put("name", c.name).put("code", c.code))
                    }
                })
        }

        "liveChannels" -> {
            val colId = if (p.has("columnId") && !p.isNull("columnId")) p.optLong("columnId") else null
            val page = p.optInt("pageNum", 1).coerceAtLeast(1)
            val size = p.optInt("pageSize", 20).coerceIn(1, 250)
            val res = catalogRepo.channels(colId, page, size)
            JSONObject()
                .put("returnValue", true)
                .put("pageNum", res.pageNum)
                .put("hasMore", res.hasMore)
                .put("channels", JSONArray().apply {
                    for (ch in res.channels) put(ch.toJson())
                })
        }

        "fetchM3u" -> {
            val url = p.optString("url", "")
            val channels = catalogRepo.fetchM3u(url)
            JSONObject()
                .put("returnValue", true)
                .put("channels", JSONArray().apply {
                    for (ch in channels) {
                        put(
                            JSONObject()
                                .put("channelCode", ch.channelCode)
                                .put("index", ch.index)
                                .put("name", ch.name)
                                .put("logo", ch.logo)
                                .put("group", ch.group)
                                .put("url", ch.url)
                                .put("streamUrl", ch.url)
                                .put("isAddon", true)
                                .put("now", ch.now)
                                .put("fav", ch.fav)
                        )
                    }
                })
        }

        "resolveLive" -> handleResolveLive(p)

        "abortMedia" -> {
            proxyServer.killActiveStreams()
            JSONObject().put("returnValue", true)
        }

        "prewarm" -> {
            val force = p.optBoolean("force", false)
            val s = sessionRepo.ensureSession(force = force)
            JSONObject()
                .put("returnValue", true)
                .put("sn", s.sn)
                .put("userId", s.userId)
                .put("usingSeed", s.usesSeed)
                .put("lastError", s.lastError)
        }

        "netdiag" -> handleNetdiag(p)

        "checkUpdate" -> JSONObject()
            .put("returnValue", true)
            .put("hasUpdate", false)
            .put("version", BuildConfig.VERSION_NAME)

        "setSession" -> handleSetSession(p)

        "setBearer" -> {
            val bearer = p.optString("bearer", "").trim()
            if (bearer.isEmpty()) throw IllegalArgumentException("Falta bearer")
            seedStore.setKinoBearer(bearer)
            JSONObject().put("returnValue", true).put("ok", true).put("bearer", "${bearer.take(8)}...")
        }

        "refreshConfig" -> {
            val res = configStore.refresh()
            val st = configStore.status()
            JSONObject()
                .put("returnValue", res.isSuccess)
                .put("status", remoteConfigStatusJson(st))
                .put("errorText", res.exceptionOrNull()?.message.orEmpty())
        }

        else -> JSONObject()
            .put("returnValue", false)
            .put("errorText", "Unknown method: $method")
            .put("errorCode", 404)
    }

    private fun handlePing(): JSONObject {
        val s = sessionRepo.current()
        val rc = configStore.status()
        return JSONObject()
            .put("returnValue", true)
            .put("service", SERVICE_ID)
            .put("version", BuildConfig.VERSION_NAME)
            .put("engine", "kotlin-native")
            .put("platform", "android/${Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"}")
            .put("uptime", (System.currentTimeMillis() - startTimeMs) / 1000L)
            .put("portalHosts", "provider")
            .put("proxyPort", proxyServer.port)
            .put("relayAvailable", false)
            .put("upstreamProxy", httpFactory.describeProxy() ?: JSONObject.NULL)
            .put("seeds", seedStore.status())
            .put("remoteConfig", remoteConfigStatusJson(rc))
            .put(
                "session",
                JSONObject()
                    .put("ready", s.ready)
                    .put("usingSeed", s.usesSeed)
                    .put("userId", if (s.userId.isNotEmpty()) "ok" else "")
                    .put("token", if (s.userToken.isNotEmpty()) "ok" else "")
                    .put("lastError", s.lastError)
            )
            .put("wasm", JSONObject().put("ready", false).put("engine", "kotlin-native-crypto"))
            .put("swrCache", catalogRepo.swrStatus())
            .put("proxyStats", proxyServer.stats())
            .put("errorLog", errorLogJson(errorRing.list()))
    }

    private fun handleLiveLog(p: JSONObject): JSONObject {
        val events = p.optJSONArray("events")
        if (events != null) {
            synchronized(liveLogRing) {
                for (i in 0 until minOf(events.length(), 40)) {
                    val ev = events.optJSONObject(i) ?: continue
                    liveLogRing.addLast(
                        JSONObject()
                            .put("at", System.currentTimeMillis())
                            .put("ev", ev.optString("ev", "").take(24))
                            .put("t", ev.optDouble("t", 0.0))
                            .put("rs", ev.optInt("rs", 0))
                            .put("err", ev.optInt("err", 0))
                            .put("buf", ev.optDouble("buf", 0.0))
                            .put("ch", ev.optString("ch", "").take(40))
                    )
                }
                while (liveLogRing.size > 60) liveLogRing.removeFirst()
            }
        }
        return JSONObject()
            .put("returnValue", true)
            .put("events", synchronized(liveLogRing) { JSONArray(liveLogRing.toList()) })
            .put("proxyStats", proxyServer.stats())
            .put("errorLog", errorLogJson(errorRing.list()))
    }

    private suspend fun handleResolveLive(p: JSONObject): JSONObject {
        val streamUrl = p.optString("streamUrl", "")
        val channelCode = p.optString("channelCode", "")
        val force = p.optBoolean("force", false)
        val chName = p.optString("name", "")
        proxyServer.start()

        val tvPlusCode = when {
            streamUrl.startsWith("tvplus:", ignoreCase = true) -> streamUrl.substring(7)
            channelCode.startsWith("tvplus:", ignoreCase = true) -> channelCode.substring(7)
            else -> null
        }

        if (tvPlusCode != null) {
            try {
                val tv = tvPlusResolver.resolve(tvPlusCode, force)
                val is247 = LIVE_247_RE.containsMatchIn(chName.ifEmpty { tvPlusCode })
                val token = proxyServer.addStream(tv.url, tv.headers, isLive = true, is247 = is247)
                return JSONObject()
                    .put("returnValue", true)
                    .put("url", tv.url)
                    .put("proxyPath", "${proxyServer.baseUrl()}/media/$token/stream.m3u8")
                    .put("isHls", true)
            } catch (err: Throwable) {
                if (channelCode.isEmpty() || channelCode.startsWith("tvplus:", ignoreCase = true)) {
                    throw err
                }
            }
        }

        if (streamUrl.isNotEmpty() && !streamUrl.startsWith("tvplus:", ignoreCase = true)) {
            val is247 = LIVE_247_RE.containsMatchIn(chName)
            val token = proxyServer.addStream(streamUrl, emptyMap(), isLive = true, is247 = is247)
            return JSONObject()
                .put("returnValue", true)
                .put("url", streamUrl)
                .put("proxyPath", "${proxyServer.baseUrl()}/media/$token/stream.m3u8")
                .put("isHls", true)
        }

        if (channelCode.isEmpty()) throw IllegalArgumentException("channelCode requerido")
        val live = catalogRepo.resolveLive(channelCode, force)
        val is247 = LIVE_247_RE.containsMatchIn(live.name.ifEmpty { chName })
        val backups = live.backupUrls.map { app.jixen.media.domain.model.BackupSource(it) }
        val token = proxyServer.addStream(live.url, live.headers, backupUrls = backups, isLive = true, is247 = is247)
        return JSONObject()
            .put("returnValue", true)
            .put("url", live.url)
            .put("proxyPath", "${proxyServer.baseUrl()}/media/$token/stream.m3u8")
            .put("mime", live.mime)
            .put("name", live.name)
            .put("isHls", true)
            .put("headers", JSONObject(live.headers))
            .put("backupUrls", JSONArray(live.backupUrls))
    }

    private suspend fun handleNetdiag(p: JSONObject): JSONObject {
        val hosts = ArrayList<String>()
        p.optJSONArray("hosts")?.let { arr ->
            for (i in 0 until arr.length()) arr.optString(i).takeIf { it.isNotBlank() }?.let(hosts::add)
        }
        hosts.addAll(configStore.orderedHosts())
        for (c in dnsResolver.summary()) {
            if (c.at < 120_000L && !hosts.contains(c.host)) hosts.add(c.host)
        }

        val screen = if (p.optInt("screenW", 0) > 0 && p.optInt("screenH", 0) > 0) {
            JSONObject()
                .put("w", p.optInt("screenW"))
                .put("h", p.optInt("screenH"))
                .put("scale", p.optDouble("screenScale", 0.0))
                .put("panelW", p.optInt("panelW", 0))
                .put("panelH", p.optInt("panelH", 0))
        } else null

        val report = diagnosticsRunner.run(hosts, screen)
        val sessionErr = try {
            sessionRepo.ensureSession()
            ""
        } catch (t: Throwable) {
            t.message.orEmpty()
        }
        val firstHost = configStore.orderedHosts().firstOrNull().orEmpty()
        val portalUrl = if (firstHost.isNotEmpty()) "https://$firstHost/api/portalCore/v8/active" else ""
        val layers = diagnosticsRunner.runLayers(
            portalUrl = portalUrl,
            session = sessionRepo.current(),
            sessionError = sessionErr,
            liveUrl = p.optString("liveUrl", ""),
            liveHeaders = jsonToMap(p.optJSONObject("liveHeaders")),
            vodUrl = p.optString("vodUrl", ""),
            vodHeaders = jsonToMap(p.optJSONObject("vodHeaders")),
        )

        return report
            .put("returnValue", true)
            .put("version", BuildConfig.VERSION_NAME)
            .put("layers", layers)
            .put("liveLog", synchronized(liveLogRing) { JSONArray(liveLogRing.toList().takeLast(24)) })
            .put("proxyStats", proxyServer.stats())
            .put("errorLog", errorLogJson(errorRing.list()))
            .put(
                "codec",
                JSONObject()
                    .put("h264", p.optString("codecH264", ""))
                    .put("hevc", p.optString("codecHEVC", ""))
                    .put("hls", p.optString("codecHLS", ""))
            )
    }

    private suspend fun handleSetSession(p: JSONObject): JSONObject {
        if (p.optString("action") == "reset" || p.optBoolean("reset", false)) {
            val s = sessionRepo.resetIdentity()
            return JSONObject()
                .put("returnValue", true)
                .put("ok", true)
                .put("reset", true)
                .put(
                    "identity",
                    JSONObject()
                        .put("ok", true)
                        .put("userId", s.userId)
                        .put("sn", s.sn)
                        .put("usesSeed", s.usesSeed)
                        .put("isShared", s.isShared)
                )
        }
        if (p.optString("action") == "shared" || p.optBoolean("useShared", false)) {
            val s = sessionRepo.loginSharedAccount()
            return JSONObject()
                .put("returnValue", true)
                .put("ok", true)
                .put("shared", true)
                .put("session", JSONObject().put("userId", s.userId).put("sn", s.sn))
        }
        val uid = p.optString("userId", "").trim()
        val tok = p.optString("userToken", "").trim()
        val sn = p.optString("sn", "").trim()
        if (uid.isEmpty() || tok.isEmpty()) throw IllegalArgumentException("Faltan userId o userToken")
        val ok = sessionRepo.setManualSession(uid, tok, sn)
        return JSONObject().put("returnValue", true).put("ok", ok).put("userId", uid)
    }

    private fun wrapResolvedStream(r: ResolvedStream): JSONObject {
        proxyServer.start()
        val isHls = r.isHls || r.url.contains(".m3u8", ignoreCase = true) || r.mime.contains("mpegurl", ignoreCase = true)
        val ext = when {
            isHls -> "m3u8"
            r.mime == "video/mp4" -> "mp4"
            else -> "ts"
        }
        val token = proxyServer.addStream(
            url = r.url,
            headers = r.headers,
            duration = r.duration,
            backupUrls = r.backupUrls,
            isLive = false,
            is247 = false,
        )
        return JSONObject()
            .put("returnValue", true)
            .put("url", r.url)
            .put("proxyPath", "${proxyServer.baseUrl()}/media/$token/stream.$ext")
            .put("mime", if (isHls && r.mime.isEmpty()) "application/x-mpegurl" else r.mime)
            .put("codec", r.codec)
            .put("quality", r.quality)
            .put("duration", r.duration)
            .put("trackIndex", r.trackIndex)
            .put("audio", r.audio)
            .put("name", r.name)
            .put("isHls", isHls)
            .put("headers", JSONObject(r.headers))
            .put("subtitles", wrapSubtitles(r.subtitles))
            .apply {
                r.selectedTrack?.let { put("selectedTrack", trackJson(it)) }
                if (r.availableTracks.isNotEmpty()) {
                    put("availableTracks", JSONArray().apply { for (t in r.availableTracks) put(trackJson(t)) })
                }
            }
    }

    private fun wrapSubtitles(subs: List<SubtitleTrack>): JSONArray {
        val out = JSONArray()
        for (s in subs) {
            out.put(
                JSONObject()
                    .put("lang", s.lang)
                    .put("format", s.format)
                    .put("url", proxyServer.addSubtitle(s.url))
            )
        }
        return out
    }

    private fun trackJson(t: app.jixen.media.domain.model.MediaTrack): JSONObject = JSONObject()
        .put("codec", t.codec)
        .put("format", t.format)
        .put("quality", t.quality)
        .put("height", t.height)
        .put("bitrateKbps", t.bitrateKbps)
        .put("frameRate", t.frameRate)
        .put("index", t.index)
        .put("audio", t.audio)

    private fun remoteConfigStatusJson(st: app.jixen.media.domain.model.RemoteConfigStatus) = JSONObject()
        .put("loaded", st.loaded)
        .put("source", st.source)
        .put("updatedAt", st.updatedAt)
        .put("version", st.version)
        .put("apkVersion", st.apkVersion)
        .put("hostsCount", st.hostsCount)
        .put("seedUrlsCount", st.seedUrlsCount)
        .put("lastError", st.lastError)

    private fun errorLogJson(list: List<ErrorEntry>): JSONArray = JSONArray().apply {
        for (e in list) put(JSONObject().put("at", e.at).put("src", e.src).put("msg", e.msg))
    }

    private fun jsonToMap(obj: JSONObject?): Map<String, String> {
        if (obj == null) return emptyMap()
        val out = LinkedHashMap<String, String>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            out[k] = obj.optString(k, "")
        }
        return out
    }

    private fun readLine(input: BufferedInputStream): String? {
        val baos = ByteArrayOutputStream()
        var saw = false
        while (true) {
            val ch = input.read()
            if (ch == -1) return if (saw) baos.toString("UTF-8") else null
            saw = true
            if (ch == '\n'.code) break
            if (ch != '\r'.code) {
                baos.write(ch)
                if (baos.size() > 8192) break
            }
        }
        return baos.toString("UTF-8")
    }

    private fun readExactly(input: BufferedInputStream, length: Int): ByteArray {
        val out = ByteArray(length)
        var read = 0
        while (read < length) {
            val n = input.read(out, read, length - read)
            if (n <= 0) break
            read += n
        }
        return if (read == length) out else out.copyOf(read)
    }

    private fun sendJson(out: BufferedOutputStream, status: Int, allowOrigin: String, obj: JSONObject) {
        val bytes = obj.toString().toByteArray(Charsets.UTF_8)
        val reason = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            else -> "Error"
        }
        val hdr = buildString {
            append("HTTP/1.1 ").append(status).append(' ').append(reason).append("\r\n")
            append("Content-Type: application/json; charset=utf-8\r\n")
            append("Content-Length: ").append(bytes.size).append("\r\n")
            append("Access-Control-Allow-Origin: ").append(allowOrigin).append("\r\n")
            append("Access-Control-Allow-Headers: *\r\n")
            append("Vary: Origin\r\n")
            append("Cache-Control: no-store\r\n")
            append("Connection: close\r\n\r\n")
        }
        out.write(hdr.toByteArray(Charsets.US_ASCII))
        out.write(bytes)
        out.flush()
    }

    companion object {
        private const val TAG = "JixenRpcServer"
        private const val SERVICE_ID = "app.jixen.media.service"
        private const val MAX_BODY_BYTES = 1024 * 1024
        private val RPC_PATH_RE = Regex("^/rpc/([A-Za-z0-9_.-]+)$")
        private val LIVE_247_RE = Regex("24[\\s/-]?7", RegexOption.IGNORE_CASE)

        private val SUPPORTED_COMMANDS = listOf(
            "ping", "setProxy", "keepAlive", "heartbeat", "liveLog",
            "home", "search", "detail", "resolve", "resolveSmooth",
            "mediaInfo", "imageProxy", "liveChannels", "liveCategories",
            "fetchM3u", "resolveLive", "abortMedia", "prewarm",
            "netdiag", "checkUpdate", "setSession", "setBearer", "refreshConfig",
        )
    }
}
