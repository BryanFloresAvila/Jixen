package app.jixen.media.data.network

import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.domain.model.UpstreamProxyConfig
import okhttp3.Credentials
import okhttp3.OkHttpClient
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URI
import java.security.SecureRandom
import java.util.concurrent.TimeUnit
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManager
import java.net.InetAddress
import java.net.Socket

class HttpClientFactory(
    val dnsResolver: DohDnsResolver,
    private val fileStore: JsonFileStore,
) {
    @Volatile
    private var proxyConfig: UpstreamProxyConfig? = null

    @Volatile
    private var sharedClient: OkHttpClient = buildClient(null, null)

    @Volatile
    private var streamClient: OkHttpClient = buildStreamClient(null, null)

    init {
        fileStore.readObject(PROXY_FILE)?.optString("url", "")?.let { saved ->
            if (saved.isNotBlank()) {
                configureProxy(saved, persist = false)
            }
        }
    }

    fun client(): OkHttpClient = sharedClient

    fun streamClient(): OkHttpClient = streamClient

    fun cacheFlyMaskedClient(): OkHttpClient =
        buildStreamClient(proxyConfig, sniOverride = "cachefly.net")

    fun describeProxy(): JSONObject? {
        val cfg = proxyConfig ?: return null
        return JSONObject()
            .put("host", cfg.host)
            .put("port", cfg.port)
            .put("auth", cfg.auth.isNotEmpty())
    }

    fun configureProxy(rawUrl: String, persist: Boolean = true): UpstreamProxyConfig? {
        val trimmed = rawUrl.trim()
        val parsed = if (trimmed.isEmpty()) null else parseProxy(trimmed)
        if (trimmed.isNotEmpty() && parsed == null) {
            throw IllegalArgumentException("Dirección de proxy inválida. Usa http://usuario:clave@host:puerto")
        }
        proxyConfig = parsed
        sharedClient = buildClient(parsed, null)
        streamClient = buildStreamClient(parsed, null)
        if (persist) {
            fileStore.writeObject(PROXY_FILE, JSONObject().put("url", trimmed))
        }
        return parsed
    }

    fun parseProxy(raw: String): UpstreamProxyConfig? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val withScheme = if (
            trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) trimmed else "http://$trimmed"
        return try {
            val uri = URI(withScheme)
            val host = uri.host ?: return null
            val port = if (uri.port in 1..65535) uri.port else 8080
            val auth = uri.userInfo.orEmpty()
            val secure = uri.scheme.equals("https", ignoreCase = true)
            UpstreamProxyConfig(host = host, port = port, auth = auth, secure = secure)
        } catch (_: Throwable) {
            null
        }
    }

    private fun buildClient(proxyCfg: UpstreamProxyConfig?, sniOverride: String?): OkHttpClient {
        return baseBuilder(proxyCfg, sniOverride)
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    }

    private fun buildStreamClient(proxyCfg: UpstreamProxyConfig?, sniOverride: String?): OkHttpClient {
        return baseBuilder(proxyCfg, sniOverride)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    }

    private fun baseBuilder(proxyCfg: UpstreamProxyConfig?, sniOverride: String?): OkHttpClient.Builder {
        val trustAll = DohDnsResolver.trustAllManager()
        val ssl = SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<TrustManager>(trustAll), SecureRandom())
        }
        val socketFactory: SSLSocketFactory = if (sniOverride.isNullOrBlank()) {
            ssl.socketFactory
        } else {
            SniOverrideSocketFactory(ssl.socketFactory, sniOverride)
        }

        val builder = OkHttpClient.Builder()
            .dns(dnsResolver)
            .sslSocketFactory(socketFactory, trustAll)
            .hostnameVerifier { _, _ -> true }
            .retryOnConnectionFailure(true)

        if (proxyCfg != null) {
            builder.proxy(Proxy(Proxy.Type.HTTP, InetSocketAddress(proxyCfg.host, proxyCfg.port)))
            if (proxyCfg.auth.contains(':')) {
                val user = proxyCfg.auth.substringBefore(':')
                val pass = proxyCfg.auth.substringAfter(':')
                val creds = Credentials.basic(user, pass)
                builder.proxyAuthenticator { _, response ->
                    response.request.newBuilder()
                        .header("Proxy-Authorization", creds)
                        .build()
                }
            }
        }
        return builder
    }

    private class SniOverrideSocketFactory(
        private val delegate: SSLSocketFactory,
        private val sniHost: String,
    ) : SSLSocketFactory() {
        override fun getDefaultCipherSuites(): Array<String> = delegate.defaultCipherSuites
        override fun getSupportedCipherSuites(): Array<String> = delegate.supportedCipherSuites

        private fun applySni(socket: Socket): Socket {
            if (socket is SSLSocket) {
                try {
                    val params = socket.sslParameters
                    params.serverNames = listOf(SNIHostName(sniHost))
                    socket.sslParameters = params
                } catch (_: Throwable) {
                }
            }
            return socket
        }

        override fun createSocket(s: Socket, host: String, port: Int, autoClose: Boolean): Socket =
            applySni(delegate.createSocket(s, sniHost, port, autoClose))

        override fun createSocket(host: String, port: Int): Socket =
            applySni(delegate.createSocket(host, port))

        override fun createSocket(host: String, port: Int, localHost: InetAddress, localPort: Int): Socket =
            applySni(delegate.createSocket(host, port, localHost, localPort))

        override fun createSocket(host: InetAddress, port: Int): Socket =
            applySni(delegate.createSocket(host, port))

        override fun createSocket(address: InetAddress, port: Int, localAddress: InetAddress, localPort: Int): Socket =
            applySni(delegate.createSocket(address, port, localAddress, localPort))
    }

    companion object {
        private const val PROXY_FILE = "jixen-proxy.json"

        fun isCacheFlyHost(host: String?): Boolean {
            if (host.isNullOrBlank()) return false
            return CACHEFLY_IP_RE.containsMatchIn(host) || CACHEFLY_HOST_RE.containsMatchIn(host)
        }

        private val CACHEFLY_IP_RE = Regex("^(66\\.225\\.|205\\.234\\.|167\\.99\\.)")
        private val CACHEFLY_HOST_RE = Regex(
            "(swzablvpm|kyalbhxgw|m3x8o50te|qnrgmzpcw|faolmbghu)",
            RegexOption.IGNORE_CASE,
        )
    }
}
