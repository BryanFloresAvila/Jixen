package app.jixen.media.server

import android.content.res.AssetManager
import android.util.Log
import android.webkit.WebResourceResponse
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class LocalAssetServer(
    private val assets: AssetManager,
    private val assetRoot: String = "web",
    private val preferredPort: Int = 18551,
) {
    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private var workers: ExecutorService? = null

    @Volatile
    var port: Int = 0
        private set

    fun start(): Int {
        if (running.get() && port > 0) return port

        val socket = try {
            LoopbackSockets.bind(preferredPort)
        } catch (_: Throwable) {
            LoopbackSockets.bind(0)
        }

        serverSocket = socket
        port = socket.localPort
        running.set(true)
        workers = Executors.newFixedThreadPool(4)

        Thread({
            while (running.get()) {
                try {
                    val client = socket.accept()
                    workers?.execute { handleClient(client) }
                } catch (_: Throwable) {
                    if (running.get()) Log.w(TAG, "Asset server accept interrupted")
                }
            }
        }, "jixen-asset-server").apply {
            isDaemon = true
            start()
        }

        Log.i(TAG, "Local asset server listening on http://127.0.0.1:$port")
        return port
    }

    fun intercept(rawUrlPath: String): WebResourceResponse {
        val rawTarget = rawUrlPath.substringBefore('?').substringBefore('#')
        val decoded = try { URLDecoder.decode(rawTarget, "UTF-8") } catch (_: Throwable) { rawTarget }
        val normalized = normalizePath(decoded)
            ?: return WebResourceResponse(
                "text/plain",
                "utf-8",
                403,
                "Forbidden",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream("Forbidden path".toByteArray(Charsets.UTF_8)),
            )

        val stream = try {
            assets.open("$assetRoot/$normalized")
        } catch (_: FileNotFoundException) {
            return WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream("Not found: $normalized".toByteArray(Charsets.UTF_8)),
            )
        }

        val mime = guessMime(normalized)
        val bareMime = mime.substringBefore(';').trim()
        val encoding = if (mime.contains("charset=utf-8")) "utf-8" else null
        val cacheControl = if (normalized.endsWith(".html") || normalized.endsWith(".json")) {
            "no-store"
        } else {
            "public, max-age=3600"
        }
        return WebResourceResponse(
            bareMime,
            encoding,
            200,
            "OK",
            mapOf(
                "Cache-Control" to cacheControl,
                "X-Content-Type-Options" to "nosniff",
            ),
            stream,
        )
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
                sock.soTimeout = 10_000
                val input = BufferedInputStream(sock.getInputStream())
                val out = BufferedOutputStream(sock.getOutputStream())

                val requestLine = readLine(input) ?: return
                while (true) {
                    val line = readLine(input) ?: break
                    if (line.isEmpty()) break
                }

                val parts = requestLine.split(" ")
                if (parts.size < 2) {
                    sendText(out, 400, "Bad Request", "Invalid request")
                    return
                }

                val method = parts[0].uppercase(Locale.ROOT)
                if (method != "GET" && method != "HEAD") {
                    sendText(out, 405, "Method Not Allowed", "Only GET and HEAD are supported")
                    return
                }

                val rawTarget = parts[1].substringBefore('?').substringBefore('#')
                val decoded = try { URLDecoder.decode(rawTarget, "UTF-8") } catch (_: Throwable) { rawTarget }
                val normalized = normalizePath(decoded)
                if (normalized == null) {
                    sendText(out, 403, "Forbidden", "Forbidden path")
                    return
                }

                val bytes = try {
                    assets.open("$assetRoot/$normalized").use { it.readBytes() }
                } catch (_: FileNotFoundException) {
                    sendText(out, 404, "Not Found", "Not found: $normalized")
                    return
                }

                val mime = guessMime(normalized)
                val cacheControl = if (normalized.endsWith(".html") || normalized.endsWith(".json")) {
                    "no-store"
                } else {
                    "public, max-age=3600"
                }

                val header = buildString {
                    append("HTTP/1.1 200 OK\r\n")
                    append("Content-Type: ").append(mime).append("\r\n")
                    append("Content-Length: ").append(bytes.size).append("\r\n")
                    append("Cache-Control: ").append(cacheControl).append("\r\n")
                    append("X-Content-Type-Options: nosniff\r\n")
                    append("Connection: close\r\n\r\n")
                }
                out.write(header.toByteArray(Charsets.US_ASCII))
                if (method != "HEAD") out.write(bytes)
                out.flush()
            } catch (_: Throwable) {
            }
        }
    }

    private fun readLine(input: BufferedInputStream): String? {
        val baos = ByteArrayOutputStream()
        var sawAny = false
        while (true) {
            val ch = input.read()
            if (ch == -1) return if (sawAny) baos.toString("UTF-8") else null
            sawAny = true
            if (ch == '\n'.code) break
            if (ch != '\r'.code) {
                baos.write(ch)
                if (baos.size() > 8192) break
            }
        }
        return baos.toString("UTF-8")
    }

    private fun normalizePath(raw: String): String? {
        if (raw.contains('\u0000') || raw.contains('\\')) return null
        val trimmed = raw.trimStart('/')
        val target = if (trimmed.isEmpty()) "index.html" else trimmed
        val out = ArrayList<String>()
        for (seg in target.split('/')) {
            if (seg.isEmpty() || seg == ".") continue
            if (seg == "..") return null
            out.add(seg)
        }
        return if (out.isEmpty()) "index.html" else out.joinToString("/")
    }

    private fun sendText(out: BufferedOutputStream, code: Int, reason: String, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        val header = buildString {
            append("HTTP/1.1 ").append(code).append(' ').append(reason).append("\r\n")
            append("Content-Type: text/plain; charset=utf-8\r\n")
            append("Content-Length: ").append(bytes.size).append("\r\n")
            append("Connection: close\r\n\r\n")
        }
        out.write(header.toByteArray(Charsets.US_ASCII))
        out.write(bytes)
        out.flush()
    }

    private fun guessMime(path: String): String {
        val lower = path.lowercase(Locale.ROOT)
        return when {
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html; charset=utf-8"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript; charset=utf-8"
            lower.endsWith(".css") -> "text/css; charset=utf-8"
            lower.endsWith(".json") -> "application/json; charset=utf-8"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".gif") -> "image/gif"
            lower.endsWith(".ico") -> "image/x-icon"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".wasm") -> "application/wasm"
            lower.endsWith(".m3u8") -> "application/vnd.apple.mpegurl"
            lower.endsWith(".ts") -> "video/mp2t"
            lower.endsWith(".mp4") -> "video/mp4"
            else -> "application/octet-stream"
        }
    }

    companion object {
        private const val TAG = "JixenAssetServer"
    }
}
