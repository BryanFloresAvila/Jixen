package app.jixen.media.data.network

import app.jixen.media.domain.model.DnsResolution
import app.jixen.media.domain.model.DohProvider
import app.jixen.media.domain.model.TcpProbeResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.Dns
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import java.security.SecureRandom
import java.security.cert.X509Certificate

class DohDnsResolver : Dns {
    private data class CacheEntry(
        val ips: List<String>,
        val at: Long,
        val ttlMs: Long,
        val source: String,
    )

    private val cache = ConcurrentHashMap<String, CacheEntry>()
    private val dialIndex = ConcurrentHashMap<String, Int>()
    private val providerDownUntil = ConcurrentHashMap<String, Long>()

    @Volatile
    private var mode: String = "auto"

    private val dohClient: OkHttpClient by lazy {
        val trustAll = trustAllManager()
        val ssl = SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<TrustManager>(trustAll), SecureRandom())
        }
        OkHttpClient.Builder()
            .connectTimeout(DOH_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .readTimeout(DOH_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .sslSocketFactory(ssl.socketFactory, trustAll)
            .hostnameVerifier { _, _ -> true }
            .build()
    }

    fun mode(): String = mode

    fun clearCache(host: String? = null) {
        if (host.isNullOrBlank()) {
            cache.clear()
            dialIndex.clear()
        } else {
            cache.remove(host)
        }
    }

    fun cached(host: String): DnsResolution? {
        val entry = cache[host] ?: return null
        if (System.currentTimeMillis() - entry.at > entry.ttlMs) return null
        return DnsResolution(host, entry.ips, entry.source, entry.at)
    }

    fun dial(host: String, ips: List<String>): String {
        if (ips.isEmpty()) return ""
        if (ips.size == 1) return ips[0]
        val next = ((dialIndex[host] ?: 0) + 1) % ips.size
        dialIndex[host] = next
        return ips[next]
    }

    fun summary(): List<DnsResolution> {
        val now = System.currentTimeMillis()
        return cache.entries.map { (h, e) ->
            DnsResolution(h, e.ips, e.source, now - e.at)
        }
    }

    override fun lookup(hostname: String): List<InetAddress> {
        if (isIpv4(hostname)) return listOf(InetAddress.getByName(hostname))
        cached(hostname)?.let { res ->
            if (res.ips.isNotEmpty()) {
                return res.ips.map { InetAddress.getByName(it) }
            }
        }
        // Check static bootstrap first for speed, then system DNS; async DoH warms the cache.
        val dohIps = queryDohBlocking(hostname, maxProviders = 4)
        if (dohIps.isNotEmpty()) {
            putCache(hostname, dohIps, "doh", CACHE_TTL_MS)
            return dohIps.map { InetAddress.getByName(it) }
        }
        STATIC_BOOTSTRAP[hostname]?.let { boot ->
            putCache(hostname, boot, "static", STATIC_TTL_MS)
            return boot.map { InetAddress.getByName(it) }
        }
        val sys = Dns.SYSTEM.lookup(hostname)
        val sysIps = sys.mapNotNull { it.hostAddress }.filter { isIpv4(it) }.distinct()
        if (sysIps.isNotEmpty()) {
            putCache(hostname, sysIps, "system", SYSTEM_CACHE_TTL_MS)
        }
        return sys
    }

    suspend fun resolve(host: String, dohOnly: Boolean = false): DnsResolution? = withContext(Dispatchers.IO) {
        if (host.isBlank()) return@withContext null
        if (isIpv4(host)) {
            return@withContext DnsResolution(host, listOf(host), "ip", System.currentTimeMillis())
        }
        cached(host)?.let { c ->
            if (!dohOnly || c.source == "doh") return@withContext c
        }
        if (mode != "system" || dohOnly) {
            val dohIps = queryDohParallel(host)
            if (dohIps.isNotEmpty()) {
                return@withContext putCache(host, dohIps, "doh", CACHE_TTL_MS)
            }
        }
        if (!dohOnly) {
            STATIC_BOOTSTRAP[host]?.let { boot ->
                return@withContext putCache(host, boot, "static", STATIC_TTL_MS)
            }
            val sysIps = systemLookup(host)
            if (sysIps.isNotEmpty()) {
                return@withContext putCache(host, sysIps, "system", SYSTEM_CACHE_TTL_MS)
            }
        }
        null
    }

    fun systemLookup(host: String): List<String> = try {
        InetAddress.getAllByName(host)
            .mapNotNull { it.hostAddress }
            .filter { isIpv4(it) }
            .distinct()
    } catch (_: Throwable) {
        emptyList()
    }

    fun tcpProbe(ip: String, port: Int, timeoutMs: Int = PROBE_TIMEOUT_MS): TcpProbeResult {
        if (ip.isBlank()) return TcpProbeResult(ip, port, false, 0L, "sin direccion")
        val t0 = System.currentTimeMillis()
        return try {
            Socket().use { socket ->
                socket.connect(InetSocketAddress(ip, port), timeoutMs)
            }
            TcpProbeResult(ip, port, true, System.currentTimeMillis() - t0)
        } catch (t: Throwable) {
            TcpProbeResult(
                ip,
                port,
                false,
                System.currentTimeMillis() - t0,
                t.message ?: t.javaClass.simpleName,
            )
        }
    }

    private suspend fun queryDohParallel(host: String): List<String> = coroutineScope {
        val ready = readyProviders().take(6)
        if (ready.isEmpty()) return@coroutineScope emptyList()
        val deferreds = ready.map { provider ->
            async(Dispatchers.IO) { querySingleProvider(host, provider) }
        }
        for (d in deferreds) {
            val ips = d.await()
            if (ips.isNotEmpty()) return@coroutineScope ips
        }
        emptyList()
    }

    private fun queryDohBlocking(host: String, maxProviders: Int): List<String> {
        val ready = readyProviders().take(maxProviders)
        for (provider in ready) {
            val ips = querySingleProvider(host, provider)
            if (ips.isNotEmpty()) return ips
        }
        return emptyList()
    }

    private fun querySingleProvider(host: String, provider: DohProvider): List<String> {
        val encoded = URLEncoder.encode(host, "UTF-8")
        val url = "https://${provider.ip}${provider.path}?name=$encoded&type=A"
        val req = Request.Builder()
            .url(url)
            .header("Host", provider.sni)
            .header("Accept", "application/dns-json")
            .header("User-Agent", "Jixen/1.0")
            .build()
        return try {
            dohClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    if (resp.code >= 500 || resp.code == 429) {
                        providerDownUntil[provider.ip] = System.currentTimeMillis() + PROVIDER_COOLDOWN_MS
                    }
                    return emptyList()
                }
                val json = JSONObject(resp.body?.string().orEmpty())
                val answer = json.optJSONArray("Answer") ?: return emptyList()
                val ips = ArrayList<String>()
                for (i in 0 until answer.length()) {
                    val rec = answer.optJSONObject(i) ?: continue
                    if (rec.optInt("type", 0) == 1) {
                        val ip = rec.optString("data", "").trim()
                        if (isIpv4(ip)) ips.add(ip)
                    }
                }
                if (ips.isNotEmpty()) {
                    providerDownUntil.remove(provider.ip)
                }
                ips.distinct()
            }
        } catch (_: Throwable) {
            providerDownUntil[provider.ip] = System.currentTimeMillis() + PROVIDER_COOLDOWN_MS
            emptyList()
        }
    }

    private fun readyProviders(): List<DohProvider> {
        val now = System.currentTimeMillis()
        return PROVIDERS.filter { now >= (providerDownUntil[it.ip] ?: 0L) }
    }

    private fun putCache(host: String, ips: List<String>, source: String, ttlMs: Long): DnsResolution {
        val clean = ips.distinct()
        val now = System.currentTimeMillis()
        cache[host] = CacheEntry(clean, now, ttlMs, source)
        return DnsResolution(host, clean, source, now)
    }

    companion object {
        private const val CACHE_TTL_MS = 600_000L
        private const val SYSTEM_CACHE_TTL_MS = 60_000L
        private const val STATIC_TTL_MS = 90_000L
        private const val DOH_TIMEOUT_MS = 3_500L
        private const val PROBE_TIMEOUT_MS = 3_000
        private const val PROVIDER_COOLDOWN_MS = 45_000L

        private val IPV4_RE = Regex("^\\d{1,3}(\\.\\d{1,3}){3}$")

        fun isIpv4(value: String?): Boolean = !value.isNullOrBlank() && IPV4_RE.matches(value.trim())

        val PROVIDERS: List<DohProvider> = listOf(
            DohProvider("1.1.1.1", "cloudflare-dns.com", "/dns-query"),
            DohProvider("1.0.0.1", "cloudflare-dns.com", "/dns-query"),
            DohProvider("1.1.1.2", "security.cloudflare-dns.com", "/dns-query"),
            DohProvider("8.8.8.8", "dns.google", "/resolve"),
            DohProvider("8.8.4.4", "dns.google", "/resolve"),
            DohProvider("94.140.14.14", "dns.adguard-dns.com", "/resolve"),
            DohProvider("94.140.15.15", "dns.adguard-dns.com", "/resolve"),
            DohProvider("185.222.222.222", "doh.dns.sb", "/dns-query"),
            DohProvider("45.90.28.0", "dns.nextdns.io", "/dns-query"),
            DohProvider("193.110.81.0", "dns0.eu", "/dns-query"),
            DohProvider("76.76.2.0", "freedns.controld.com", "/p0/dns-query"),
        )

        val STATIC_BOOTSTRAP: Map<String, List<String>> = mapOf(
            "mptec.dhkrxuzcy.com" to listOf("104.21.83.57", "172.67.214.241"),
            "ftmrmy.jdfey0cd.com" to listOf("104.21.77.97", "172.67.206.119"),
            "fuxok.nguvmqhpk.com" to listOf("104.21.1.145", "172.67.129.108"),
            "eajmnp.hcgv1dt8.com" to listOf("172.67.215.237", "104.21.16.208"),
            "hinumz.a878kkoyc.com" to listOf("172.67.140.134", "104.21.94.218"),
            "krdwvd.swcaw7qx.com" to listOf("172.67.139.240", "104.21.65.29"),
            "osuhk.m3x8o50te.com" to listOf("172.67.164.28", "104.21.65.148"),
            "oogoy.f30c96w8.com" to listOf("104.21.36.120", "172.67.193.253"),
        )

        fun trustAllManager(): X509TrustManager = object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        }
    }
}
