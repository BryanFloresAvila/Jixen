package app.jixen.media.server

import android.util.Log
import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.data.network.DohDnsResolver
import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.domain.crypto.PortalCipher
import app.jixen.media.domain.hls.HlsManifestRewriter
import app.jixen.media.domain.hls.HlsSequenceState
import app.jixen.media.domain.model.BackupSource
import app.jixen.media.domain.security.SsrfGuard
import okhttp3.Call
import okhttp3.Request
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
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

class MediaProxyServer(
    private val httpFactory: HttpClientFactory,
    private val dnsResolver: DohDnsResolver,
    private val errorRing: ErrorRingBuffer,
) {
    private class MediaEntry(
        @Volatile var url: String,
        val backupUrls: List<BackupSource>,
        @Volatile var backupIndex: Int = 0,
        @Volatile var headers: Map<String, String>,
        val duration: Double,
        val isLive: Boolean,
        val is247: Boolean,
        @Volatile var maskSni: Boolean = false,
        @Volatile var retriedProtocol: Boolean = false,
        @Volatile var dnsRetried: Boolean = false,
        val hlsState: HlsSequenceState = HlsSequenceState(),
    )

    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private var workers: ExecutorService? = null

    private val tokens = LinkedHashMap<String, MediaEntry>()
    private val subtitleTokens = LinkedHashMap<String, String>()
    private val activeCalls = CopyOnWriteArrayList<Call>()

    @Volatile
    private var activeToken: String? = null

    @Volatile
    var port: Int = 0
        private set

    private val reqCount = AtomicInteger(0)
    private val errCount = AtomicInteger(0)
    private val timeoutCount = AtomicInteger(0)
    private val badStatusCount = AtomicInteger(0)
    private val lastStatus = AtomicInteger(0)
    private val lastAt = AtomicLong(0L)
    @Volatile
    private var lastError: String = ""

    private val hlsNotes = ArrayDeque<JSONObject>()
    private val segNotes = ArrayDeque<JSONObject>()

    fun start(): Int {
        if (running.get() && port > 0) return port
        val socket = ServerSocket(0, 32, InetAddress.getLoopbackAddress())
        serverSocket = socket
        port = socket.localPort
        running.set(true)
        workers = Executors.newCachedThreadPool()

        Thread({
            while (running.get()) {
                try {
                    val client = socket.accept()
                    workers?.execute { handleClient(client) }
                } catch (_: Throwable) {
                    if (running.get()) Log.w(TAG, "Media proxy accept interrupted")
                }
            }
        }, "jixen-media-proxy").apply {
            isDaemon = true
            start()
        }
        Log.i(TAG, "Media proxy listening on http://127.0.0.1:$port")
        return port
    }

    fun stop() {
        running.set(false)
        killActiveStreams()
        try { serverSocket?.close() } catch (_: Throwable) {}
        serverSocket = null
        workers?.shutdownNow()
        workers = null
    }

    fun baseUrl(): String = if (port > 0) "http://127.0.0.1:$port" else ""

    fun addStream(
        url: String,
        headers: Map<String, String>,
        duration: Double = 0.0,
        backupUrls: List<BackupSource> = emptyList(),
        isLive: Boolean = false,
        is247: Boolean = false,
    ): String {
        val token = PortalCipher.randomHex(12)
        val entry = MediaEntry(
            url = url,
            backupUrls = backupUrls,
            headers = headers,
            duration = duration,
            isLive = isLive,
            is247 = is247,
        )
        synchronized(tokens) {
            tokens[token] = entry
            while (tokens.size > MAX_TOKENS) {
                val firstKey = tokens.keys.firstOrNull() ?: break
                tokens.remove(firstKey)
            }
        }
        return token
    }

    fun addSubtitle(url: String): String {
        val token = PortalCipher.randomHex(12)
        synchronized(subtitleTokens) {
            subtitleTokens[token] = url
            while (subtitleTokens.size > MAX_SUBTITLES) {
                val firstKey = subtitleTokens.keys.firstOrNull() ?: break
                subtitleTokens.remove(firstKey)
            }
        }
        return "${baseUrl()}/sub/$token.srt"
    }

    fun killActiveStreams() {
        for (call in activeCalls) {
            try { call.cancel() } catch (_: Throwable) {}
        }
        activeCalls.clear()
    }

    fun stats(): JSONObject = JSONObject()
        .put("reqs", reqCount.get())
        .put("errors", errCount.get())
        .put("timeouts", timeoutCount.get())
        .put("badStatus", badStatusCount.get())
        .put("lastError", lastError)
        .put("lastStatus", lastStatus.get())
        .put("lastAt", lastAt.get())
        .put("hls", synchronized(hlsNotes) { JSONArray(hlsNotes.toList()) })
        .put("seg", synchronized(segNotes) { JSONArray(segNotes.toList()) })

    private fun handleClient(socket: Socket) {
        socket.use { sock ->
            try {
                sock.soTimeout = 0
                sock.tcpNoDelay = true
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

                val parts = reqLine.split(" ")
                if (parts.size < 2) {
                    sendText(out, 400, "Bad Request", "invalid request")
                    return
                }
                val method = parts[0].uppercase(Locale.ROOT)
                val target = parts[1]
                val pathOnly = target.substringBefore('?')

                if (method == "OPTIONS") {
                    val hdr = "HTTP/1.1 204 No Content\r\n" +
                        "Access-Control-Allow-Origin: *\r\n" +
                        "Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n" +
                        "Access-Control-Allow-Headers: Range\r\n" +
                        "Connection: close\r\n\r\n"
                    out.write(hdr.toByteArray(Charsets.US_ASCII))
                    out.flush()
                    return
                }

                if (pathOnly == "/media/abort") {
                    killActiveStreams()
                    activeToken = null
                    sendText(out, 200, "OK", "aborted")
                    return
                }

                IMG_RE.matchEntire(pathOnly)?.let { m ->
                    serveImage(out, m.groupValues[1], redirectsLeft = 2)
                    return
                }

                SUB_RE.matchEntire(pathOnly)?.let { m ->
                    val url = synchronized(subtitleTokens) { subtitleTokens[m.groupValues[1]] }
                    if (url == null) sendText(out, 410, "Gone", "expired")
                    else serveSubtitle(out, url)
                    return
                }

                HLS_CHILD_RE.matchEntire(pathOnly)?.let { m ->
                    val token = m.groupValues[1]
                    val entry = synchronized(tokens) { tokens[token] }
                    if (entry == null) {
                        sendText(out, 410, "Gone", "expired")
                        return
                    }
                    val childUrl = try { PortalCipher.base64UrlDecode(m.groupValues[2]) } catch (_: Throwable) { "" }
                    if (!childUrl.startsWith("http://", true) && !childUrl.startsWith("https://", true)) {
                        sendText(out, 400, "Bad Request", "invalid hls child")
                        return
                    }
                    val t0 = System.currentTimeMillis()
                    val childEntry = MediaEntry(
                        url = childUrl,
                        backupUrls = entry.backupUrls,
                        backupIndex = entry.backupIndex,
                        headers = entry.headers,
                        duration = 0.0,
                        isLive = entry.isLive,
                        is247 = entry.is247,
                        hlsState = entry.hlsState,
                    )
                    val code = forwardStream(out, method, headers, childEntry, token)
                    recordSeg(childUrl, code, System.currentTimeMillis() - t0)
                    return
                }

                MEDIA_RE.matchEntire(pathOnly)?.let { m ->
                    val token = m.groupValues[1]
                    val entry = synchronized(tokens) { tokens[token] }
                    if (entry == null) {
                        sendText(out, 410, "Gone", "expired")
                        return
                    }
                    forwardStream(out, method, headers, entry, token)
                    return
                }

                sendText(out, 404, "Not Found", "not found")
            } catch (_: Throwable) {
            }
        }
    }

    private fun serveImage(out: BufferedOutputStream, b64u: String, redirectsLeft: Int) {
        val rawUrl = try { PortalCipher.base64UrlDecode(b64u) } catch (_: Throwable) { "" }
        if (!rawUrl.startsWith("http://", true) && !rawUrl.startsWith("https://", true)) {
            sendText(out, 400, "Bad Request", "url invalida")
            return
        }
        val host = try { URI(rawUrl).host.orEmpty() } catch (_: Throwable) { "" }
        if (SsrfGuard.isPrivateHostOrIp(host)) {
            sendText(out, 403, "Forbidden", "url bloqueada")
            return
        }
        if (redirectsLeft < 0) {
            sendText(out, 502, "Bad Gateway", "demasiadas redirecciones")
            return
        }
        // Check resolved IPs to prevent DNS rebinding SSRF.
        val resolved = dnsResolver.systemLookup(host)
        if (resolved.any { SsrfGuard.isPrivateHostOrIp(it) }) {
            sendText(out, 403, "Forbidden", "url bloqueada")
            return
        }

        val noRedirectClient = httpFactory.client().newBuilder()
            .followRedirects(false)
            .followSslRedirects(false)
            .build()
        val req = Request.Builder()
            .url(rawUrl)
            .header("User-Agent", "Ranger/4.9.4-17294ac0")
            .header("Accept", "image/avif,image/webp,image/apng,image/*,*/*;q=0.8")
            .build()

        try {
            noRedirectClient.newCall(req).execute().use { resp ->
                if (resp.code in 300..399) {
                    val loc = resp.header("Location")
                    if (!loc.isNullOrBlank()) {
                        val next = URI(rawUrl).resolve(loc).toString()
                        serveImage(out, PortalCipher.base64UrlEncode(next), redirectsLeft - 1)
                        return
                    }
                    sendText(out, 502, "Bad Gateway", "redireccion invalida")
                    return
                }
                val contentType = resp.header("Content-Type").orEmpty().lowercase(Locale.ROOT)
                if (resp.code >= 400 || !contentType.startsWith("image/")) {
                    sendText(
                        out,
                        if (resp.code >= 400) 502 else 415,
                        if (resp.code >= 400) "Bad Gateway" else "Unsupported Media Type",
                        "sin imagen",
                    )
                    return
                }
                val bytes = resp.body?.bytes() ?: ByteArray(0)
                val hdr = buildString {
                    append("HTTP/1.1 200 OK\r\n")
                    append("Content-Type: ").append(contentType).append("\r\n")
                    append("Content-Length: ").append(bytes.size).append("\r\n")
                    append("Access-Control-Allow-Origin: *\r\n")
                    append("Cache-Control: private, max-age=86400\r\n")
                    append("Connection: close\r\n\r\n")
                }
                out.write(hdr.toByteArray(Charsets.US_ASCII))
                out.write(bytes)
                out.flush()
            }
        } catch (_: Throwable) {
            sendText(out, 502, "Bad Gateway", "fallo de red")
        }
    }

    private fun serveSubtitle(out: BufferedOutputStream, url: String) {
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", "Ranger/4.9.4-17294ac0")
            .header("Accept", "*/*")
            .build()
        try {
            httpFactory.client().newCall(req).execute().use { resp ->
                val bytes = resp.body?.bytes() ?: ByteArray(0)
                val ok = resp.isSuccessful
                val hdr = buildString {
                    append("HTTP/1.1 ").append(if (ok) "200 OK" else "502 Bad Gateway").append("\r\n")
                    append("Content-Type: text/plain; charset=utf-8\r\n")
                    append("Content-Length: ").append(bytes.size).append("\r\n")
                    append("Access-Control-Allow-Origin: *\r\n")
                    append("Cache-Control: private, max-age=300\r\n")
                    append("Connection: close\r\n\r\n")
                }
                out.write(hdr.toByteArray(Charsets.US_ASCII))
                out.write(bytes)
                out.flush()
            }
        } catch (_: Throwable) {
            sendText(out, 502, "Bad Gateway", "subtitle upstream error")
        }
    }

    private fun forwardStream(
        out: BufferedOutputStream,
        method: String,
        clientHeaders: Map<String, String>,
        entry: MediaEntry,
        token: String,
    ): Int {
        if (activeToken != token) {
            killActiveStreams()
            activeToken = token
        }

        while (true) {
            val targetUrl = entry.url
            val reqBuilder = Request.Builder().url(targetUrl)
            if (method == "HEAD") reqBuilder.head() else reqBuilder.get()

            for ((k, v) in entry.headers) {
                if (!k.equals("Host", ignoreCase = true)) reqBuilder.header(k, v)
            }
            clientHeaders["range"]?.let { reqBuilder.header("Range", it) }
            clientHeaders["if-range"]?.let { reqBuilder.header("If-Range", it) }

            val host = try { URI(targetUrl).host.orEmpty() } catch (_: Throwable) { "" }
            val client = if (entry.maskSni && HttpClientFactory.isCacheFlyHost(host)) {
                httpFactory.cacheFlyMaskedClient()
            } else {
                httpFactory.streamClient()
            }

            val call = client.newCall(reqBuilder.build())
            activeCalls.add(call)
            try {
                var retryMasked = false
                call.execute().use { resp ->
                    reqCount.incrementAndGet()
                    lastStatus.set(resp.code)
                    lastAt.set(System.currentTimeMillis())
                    if (resp.code >= 400) badStatusCount.incrementAndGet()

                    if (!entry.maskSni &&
                        HttpClientFactory.isCacheFlyHost(host) &&
                        (resp.code == 403 || resp.code == 451)
                    ) {
                        entry.maskSni = true
                        retryMasked = true
                        return@use
                    }

                    val rawCt = resp.header("Content-Type").orEmpty().lowercase(Locale.ROOT)
                    val contentType = when {
                        rawCt.contains("mp4") -> "video/mp4"
                        rawCt.contains("mpegurl") || targetUrl.contains(".m3u8", ignoreCase = true) ->
                            "application/vnd.apple.mpegurl"
                        else -> "video/mp2t"
                    }
                    val isHls = contentType == "application/vnd.apple.mpegurl"
                    val reason = resp.message.ifBlank { "OK" }

                    if (method == "HEAD") {
                        val hdr = buildString {
                            append("HTTP/1.1 ").append(resp.code).append(' ').append(reason).append("\r\n")
                            append("Content-Type: ").append(contentType).append("\r\n")
                            append("Accept-Ranges: ").append(resp.header("Accept-Ranges") ?: "bytes").append("\r\n")
                            resp.header("Content-Length")?.let { append("Content-Length: ").append(it).append("\r\n") }
                            resp.header("Content-Range")?.let { append("Content-Range: ").append(it).append("\r\n") }
                            append("Access-Control-Allow-Origin: *\r\n")
                            append("Cache-Control: ").append(if (isHls) "no-cache, no-store" else "private, max-age=120").append("\r\n")
                            append("Connection: close\r\n\r\n")
                        }
                        out.write(hdr.toByteArray(Charsets.US_ASCII))
                        out.flush()
                        return resp.code
                    }

                    if (isHls) {
                        val manifest = resp.body?.string().orEmpty()
                        val rewritten = HlsManifestRewriter.rewrite(
                            manifest = manifest,
                            baseUrl = targetUrl,
                            isLive247 = entry.isLive && entry.is247,
                            isLive = entry.isLive,
                            seqState = entry.hlsState,
                        ) { resolved ->
                            "${baseUrl()}/hls/$token/${PortalCipher.base64UrlEncode(resolved)}"
                        }
                        recordHls(manifest, entry.isLive && entry.is247)
                        val bytes = rewritten.toByteArray(Charsets.UTF_8)
                        val hdr = buildString {
                            append("HTTP/1.1 ").append(resp.code).append(' ').append(reason).append("\r\n")
                            append("Content-Type: ").append(contentType).append("\r\n")
                            append("Content-Length: ").append(bytes.size).append("\r\n")
                            append("Access-Control-Allow-Origin: *\r\n")
                            append("Cache-Control: no-cache, no-store\r\n")
                            append("Connection: close\r\n\r\n")
                        }
                        out.write(hdr.toByteArray(Charsets.US_ASCII))
                        out.write(bytes)
                        out.flush()
                        return resp.code
                    }

                    val hdr = buildString {
                        append("HTTP/1.1 ").append(resp.code).append(' ').append(reason).append("\r\n")
                        append("Content-Type: ").append(contentType).append("\r\n")
                        append("Accept-Ranges: ").append(resp.header("Accept-Ranges") ?: "bytes").append("\r\n")
                        resp.header("Content-Length")?.let { append("Content-Length: ").append(it).append("\r\n") }
                        resp.header("Content-Range")?.let { append("Content-Range: ").append(it).append("\r\n") }
                        append("Access-Control-Allow-Origin: *\r\n")
                        append("Cache-Control: private, max-age=120\r\n")
                        append("Connection: close\r\n\r\n")
                    }
                    out.write(hdr.toByteArray(Charsets.US_ASCII))
                    out.flush()

                    resp.body?.byteStream()?.use { bodyStream ->
                        val buf = ByteArray(32 * 1024)
                        while (true) {
                            val n = bodyStream.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                        }
                        out.flush()
                    }
                    return resp.code
                }
                if (retryMasked) continue
            } catch (t: Throwable) {
                errCount.incrementAndGet()
                val msg = t.message ?: t.javaClass.simpleName
                lastError = msg
                lastAt.set(System.currentTimeMillis())
                errorRing.record("proxy.upstream", msg)

                if (msg.contains("timeout", ignoreCase = true)) {
                    timeoutCount.incrementAndGet()
                }
                if (call.isCanceled()) return 0

                if (!entry.maskSni && HttpClientFactory.isCacheFlyHost(host)) {
                    entry.maskSni = true
                    continue
                }
                if (!entry.retriedProtocol && (targetUrl.startsWith("http://", true) || targetUrl.startsWith("https://", true))) {
                    entry.retriedProtocol = true
                    entry.dnsRetried = false
                    entry.url = if (targetUrl.startsWith("https://", true)) {
                        targetUrl.replaceFirst(Regex("^https://", RegexOption.IGNORE_CASE), "http://")
                    } else {
                        targetUrl.replaceFirst(Regex("^http://", RegexOption.IGNORE_CASE), "https://")
                    }
                    continue
                }
                if (!entry.dnsRetried && host.isNotEmpty() && !DohDnsResolver.isIpv4(host)) {
                    entry.dnsRetried = true
                    dnsResolver.clearCache(host)
                    continue
                }
                if (entry.backupIndex < entry.backupUrls.size) {
                    val next = entry.backupUrls[entry.backupIndex++]
                    entry.url = next.url
                    if (next.headers.isNotEmpty()) entry.headers = next.headers
                    entry.retriedProtocol = false
                    entry.maskSni = false
                    entry.dnsRetried = false
                    continue
                }
                sendText(out, 502, "Bad Gateway", "upstream error")
                return 502
            } finally {
                activeCalls.remove(call)
            }
        }
    }

    private fun recordHls(manifest: String, is247: Boolean) {
        val segs = manifest.lineSequence().count { it.isNotBlank() && !it.startsWith("#") }
        val item = JSONObject()
            .put("at", System.currentTimeMillis())
            .put("segs", segs)
            .put("l247", if (is247) 1 else 0)
        synchronized(hlsNotes) {
            hlsNotes.addLast(item)
            while (hlsNotes.size > 6) hlsNotes.removeFirst()
        }
    }

    private fun recordSeg(url: String, code: Int, ms: Long) {
        val item = JSONObject()
            .put("at", System.currentTimeMillis())
            .put("p", url.takeLast(26))
            .put("code", code)
            .put("ms", ms)
        synchronized(segNotes) {
            segNotes.addLast(item)
            while (segNotes.size > 12) segNotes.removeFirst()
        }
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

    private fun sendText(out: BufferedOutputStream, code: Int, reason: String, body: String) {
        try {
            val bytes = body.toByteArray(Charsets.UTF_8)
            val hdr = buildString {
                append("HTTP/1.1 ").append(code).append(' ').append(reason).append("\r\n")
                append("Content-Type: text/plain; charset=utf-8\r\n")
                append("Content-Length: ").append(bytes.size).append("\r\n")
                append("Access-Control-Allow-Origin: *\r\n")
                append("Cache-Control: no-store\r\n")
                append("Connection: close\r\n\r\n")
            }
            out.write(hdr.toByteArray(Charsets.US_ASCII))
            out.write(bytes)
            out.flush()
        } catch (_: Throwable) {
        }
    }

    companion object {
        private const val TAG = "JixenMediaProxy"
        private const val MAX_TOKENS = 6
        private const val MAX_SUBTITLES = 12

        private val IMG_RE = Regex("^/img/([A-Za-z0-9_-]+)$")
        private val SUB_RE = Regex("^/sub/([a-f0-9]{24})\\.srt$")
        private val HLS_CHILD_RE = Regex("^/hls/([a-f0-9]{24})/([A-Za-z0-9_-]+)$")
        private val MEDIA_RE = Regex("^/media/([a-f0-9]{24})(?:/.*)?$")
    }
}
