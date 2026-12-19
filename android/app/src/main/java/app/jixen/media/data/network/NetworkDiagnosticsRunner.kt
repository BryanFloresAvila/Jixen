package app.jixen.media.data.network

import app.jixen.media.domain.model.DnsLayerResult
import app.jixen.media.domain.model.HostDiagnostic
import app.jixen.media.domain.model.HttpCheckResult
import app.jixen.media.domain.model.LayerProbe
import app.jixen.media.domain.model.PortalSession
import app.jixen.media.domain.model.ProviderProbe
import app.jixen.media.domain.model.PublicIpProbe
import app.jixen.media.domain.model.TcpProbeResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class NetworkDiagnosticsRunner(
    private val dnsResolver: DohDnsResolver,
    private val httpFactory: HttpClientFactory,
) {
    private val probeClient by lazy {
        httpFactory.client().newBuilder()
            .connectTimeout(HTTP_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .readTimeout(HTTP_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .followRedirects(false)
            .build()
    }

    suspend fun run(
        hosts: List<String>,
        screen: JSONObject? = null,
    ): JSONObject = coroutineScope {
        val t0 = System.currentTimeMillis()
        val uniqueHosts = hosts.filter { it.isNotBlank() }.distinct().take(MAX_HOSTS)

        val providersJob = async(Dispatchers.IO) {
            DohDnsResolver.PROVIDERS.map { p ->
                async(Dispatchers.IO) {
                    withTimeoutOrNull(PROVIDER_DEADLINE_MS) {
                        val tcp = dnsResolver.tcpProbe(p.ip, 443)
                        ProviderProbe(
                            ip = p.ip,
                            sni = p.sni,
                            reachable = tcp.ok,
                            ms = tcp.ms,
                            error = tcp.error,
                        )
                    } ?: ProviderProbe(
                        ip = p.ip,
                        sni = p.sni,
                        reachable = false,
                        ms = PROVIDER_DEADLINE_MS,
                        error = "sin respuesta",
                        timeout = true,
                    )
                }
            }.awaitAll()
        }

        val hostsJob = async(Dispatchers.IO) {
            uniqueHosts.map { host ->
                async(Dispatchers.IO) {
                    withTimeoutOrNull(HOST_DEADLINE_MS) {
                        checkHost(host)
                    } ?: HostDiagnostic(
                        host = host,
                        system = DnsLayerResult(ok = false, ms = HOST_DEADLINE_MS, error = "sin respuesta"),
                        doh = DnsLayerResult(ok = false, ms = HOST_DEADLINE_MS, error = "sin respuesta"),
                        mismatch = false,
                        verdict = "sin-tiempo",
                        timeout = true,
                    )
                }
            }.awaitAll()
        }

        val publicIpJob = async(Dispatchers.IO) {
            withTimeoutOrNull(LAYER_DEADLINE_MS) { checkPublicIp() }
                ?: PublicIpProbe(ok = false, error = "sin respuesta", ms = LAYER_DEADLINE_MS, timeout = true)
        }

        val providers = providersJob.await()
        val hostResults = hostsJob.await()
        val publicIp = publicIpJob.await()

        JSONObject()
            .put("at", System.currentTimeMillis())
            .put("tookMs", System.currentTimeMillis() - t0)
            .put("mode", dnsResolver.mode())
            .put("verdict", verdictOf(hostResults, providers))
            .put("providers", JSONArray().apply {
                for (p in providers) {
                    put(
                        JSONObject()
                            .put("ip", p.ip)
                            .put("sni", p.sni)
                            .put("reachable", p.reachable)
                            .put("ms", p.ms)
                            .put("queryMs", p.queryMs)
                            .put("error", p.error)
                            .apply { if (p.timeout) put("timeout", true) }
                    )
                }
            })
            .put("hosts", JSONArray().apply {
                for (h in hostResults) {
                    put(
                        JSONObject()
                            .put("host", h.host)
                            .put("mismatch", h.mismatch)
                            .put("verdict", h.verdict)
                            .put("dialIp", h.dialIp)
                            .put("system", dnsJson(h.system))
                            .put("doh", dnsJson(h.doh))
                            .put("tcp443", h.tcp443?.let { tcpJson(it) } ?: JSONObject.NULL)
                            .put("http", h.http?.let { httpJson(it) } ?: JSONObject.NULL)
                            .apply { if (h.timeout) put("timeout", true) }
                    )
                }
            })
            .put(
                "publicIp",
                JSONObject()
                    .put("ok", publicIp.ok)
                    .put("ip", publicIp.ip)
                    .put("status", publicIp.status)
                    .put("ms", publicIp.ms)
                    .put("error", publicIp.error)
                    .apply { if (publicIp.timeout) put("timeout", true) }
            )
            .put("cache", JSONArray().apply {
                for (c in dnsResolver.summary()) {
                    put(
                        JSONObject()
                            .put("host", c.host)
                            .put("ips", JSONArray(c.ips))
                            .put("source", c.source)
                            .put("ageMs", c.at)
                    )
                }
            })
            .put("screen", screen ?: JSONObject.NULL)
            .put("partial", false)
    }

    suspend fun runLayers(
        portalUrl: String,
        session: PortalSession,
        sessionError: String,
        liveUrl: String,
        liveHeaders: Map<String, String>,
        vodUrl: String,
        vodHeaders: Map<String, String>,
    ): JSONObject = coroutineScope {
        val portalJob = if (portalUrl.isNotBlank()) {
            async(Dispatchers.IO) { probeUrl(portalUrl, emptyMap()) }
        } else null
        val liveJob = if (liveUrl.isNotBlank()) {
            async(Dispatchers.IO) { probeUrl(liveUrl, liveHeaders) }
        } else null
        val vodJob = if (vodUrl.isNotBlank()) {
            async(Dispatchers.IO) { probeUrl(vodUrl, vodHeaders) }
        } else null

        val out = JSONObject()
        portalJob?.let { out.put("portal", layerJson(it.await())) }
        out.put("session", sessionJson(session, sessionError))
        liveJob?.let { out.put("live", layerJson(it.await())) }
        vodJob?.let { out.put("vod", layerJson(it.await())) }
        out
    }

    private suspend fun checkHost(host: String): HostDiagnostic = coroutineScope {
        val sysJob = async(Dispatchers.IO) {
            val t0 = System.currentTimeMillis()
            val ips = dnsResolver.systemLookup(host)
            val ms = System.currentTimeMillis() - t0
            if (ips.isNotEmpty()) {
                DnsLayerResult(ok = true, ips = ips, ms = ms, source = "system")
            } else {
                DnsLayerResult(ok = false, ms = ms, error = "sin respuesta")
            }
        }
        val dohJob = async(Dispatchers.IO) {
            val t0 = System.currentTimeMillis()
            val res = dnsResolver.resolve(host, dohOnly = true)
            val ms = System.currentTimeMillis() - t0
            if (res != null && res.ips.isNotEmpty()) {
                DnsLayerResult(ok = true, ips = res.ips, ms = ms, source = res.source)
            } else {
                DnsLayerResult(ok = false, ms = ms, error = "sin respuesta")
            }
        }

        val sys = sysJob.await()
        val doh = dohJob.await()
        val mismatch = sys.ok && doh.ok && sys.ips.intersect(doh.ips.toSet()).isEmpty()
        val candidates = (doh.ips + sys.ips).distinct()

        if (candidates.isEmpty()) {
            return@coroutineScope HostDiagnostic(
                host = host,
                system = sys,
                doh = doh,
                mismatch = mismatch,
                verdict = if (sys.ok || doh.ok) "sin-tcp" else "sin-salida",
            )
        }

        val tried = candidates.map { ip -> dnsResolver.tcpProbe(ip, 443) }
        val open = tried.firstOrNull { it.ok }
        if (open == null) {
            return@coroutineScope HostDiagnostic(
                host = host,
                system = sys,
                doh = doh,
                mismatch = mismatch,
                tcp443 = tried.first(),
                tried = tried,
                verdict = "sin-tcp",
            )
        }

        val http = checkHttpsHost(host, open.ip)
        val verdict = when {
            !http.ok -> "tls-falla"
            mismatch -> "dns-distinto"
            !sys.ok -> "dns-local-falla"
            else -> "ok"
        }
        HostDiagnostic(
            host = host,
            system = sys,
            doh = doh,
            mismatch = mismatch,
            tcp443 = open,
            http = http,
            dialIp = open.ip,
            tried = tried,
            verdict = verdict,
        )
    }

    private fun checkHttpsHost(host: String, ip: String): HttpCheckResult {
        val t0 = System.currentTimeMillis()
        return try {
            val req = Request.Builder()
                .url("https://$ip/")
                .header("Host", host)
                .header("User-Agent", "Jixen/1.0")
                .header("Connection", "close")
                .get()
                .build()
            probeClient.newCall(req).execute().use { resp ->
                HttpCheckResult(
                    host = host,
                    ip = ip,
                    ok = resp.code > 0,
                    status = resp.code,
                    ms = System.currentTimeMillis() - t0,
                )
            }
        } catch (t: Throwable) {
            HttpCheckResult(
                host = host,
                ip = ip,
                ok = false,
                ms = System.currentTimeMillis() - t0,
                error = t.message ?: t.javaClass.simpleName,
            )
        }
    }

    private suspend fun checkPublicIp(): PublicIpProbe = withContext(Dispatchers.IO) {
        val t0 = System.currentTimeMillis()
        return@withContext try {
            val req = Request.Builder()
                .url("https://api.ipify.org/?format=json")
                .header("User-Agent", "Jixen/1.0")
                .build()
            probeClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                val ip = try {
                    JSONObject(body).optString("ip", "")
                } catch (_: Throwable) {
                    IPV4_EXTRACT_RE.find(body)?.value.orEmpty()
                }
                if (ip.isNotEmpty()) {
                    PublicIpProbe(ok = true, ip = ip, status = resp.code, ms = System.currentTimeMillis() - t0)
                } else {
                    PublicIpProbe(
                        ok = false,
                        status = resp.code,
                        ms = System.currentTimeMillis() - t0,
                        error = "respuesta sin IP",
                    )
                }
            }
        } catch (t: Throwable) {
            PublicIpProbe(
                ok = false,
                ms = System.currentTimeMillis() - t0,
                error = t.message ?: t.javaClass.simpleName,
            )
        }
    }

    private suspend fun probeUrl(url: String, headers: Map<String, String>): LayerProbe =
        withTimeoutOrNull(LAYER_DEADLINE_MS) {
            withContext(Dispatchers.IO) {
                val t0 = System.currentTimeMillis()
                try {
                    val b = Request.Builder()
                        .url(url)
                        .head()
                        .header("User-Agent", "Ranger/4.9.4-17294ac0")
                    for ((k, v) in headers) b.header(k, v)
                    probeClient.newCall(b.build()).execute().use { resp ->
                        LayerProbe(
                            ok = resp.code in 200..499,
                            status = resp.code,
                            ms = System.currentTimeMillis() - t0,
                        )
                    }
                } catch (t: Throwable) {
                    LayerProbe(
                        ok = false,
                        ms = System.currentTimeMillis() - t0,
                        error = t.message ?: t.javaClass.simpleName,
                    )
                }
            }
        } ?: LayerProbe(ok = false, error = "sin respuesta", ms = LAYER_DEADLINE_MS, timeout = true)

    private fun verdictOf(hosts: List<HostDiagnostic>, providers: List<ProviderProbe>): String {
        val validProviders = providers.filter { !it.timeout }
        val validHosts = hosts.filter { it.verdict != "sin-tiempo" }
        if (validProviders.isEmpty() || validHosts.isEmpty()) return "incompleto"

        val reachable = validProviders.count { it.reachable }
        if (reachable == 0) return "doh-bloqueado"

        var dohOk = false
        var mismatch = false
        var localDnsFail = false
        var hostFailCount = 0

        for (h in validHosts) {
            if (h.doh.ok) dohOk = true
            if (h.mismatch) mismatch = true
            if (h.verdict == "dns-local-falla") localDnsFail = true
            if (h.verdict == "sin-tcp" || h.verdict == "tls-falla") hostFailCount++
        }

        return when {
            hostFailCount >= validHosts.size -> "sin-salida"
            mismatch -> "dns-distinto"
            localDnsFail -> "dns-local-falla"
            hostFailCount > 0 -> "algun-servidor"
            dohOk -> "ok"
            else -> "doh-sin-respuesta"
        }
    }

    private fun dnsJson(d: DnsLayerResult) = JSONObject()
        .put("ok", d.ok)
        .put("ips", JSONArray(d.ips))
        .put("ms", d.ms)
        .put("error", d.error)
        .apply { if (d.source.isNotEmpty()) put("source", d.source) }

    private fun tcpJson(t: TcpProbeResult) = JSONObject()
        .put("ip", t.ip)
        .put("port", t.port)
        .put("ok", t.ok)
        .put("ms", t.ms)
        .put("error", t.error)

    private fun httpJson(h: HttpCheckResult) = JSONObject()
        .put("host", h.host)
        .put("ip", h.ip)
        .put("ok", h.ok)
        .put("status", h.status)
        .put("ms", h.ms)
        .put("error", h.error)

    private fun layerJson(l: LayerProbe) = JSONObject()
        .put("ok", l.ok)
        .put("status", l.status)
        .put("ms", l.ms)
        .put("error", l.error)
        .apply { if (l.timeout) put("timeout", true) }

    private fun sessionJson(s: PortalSession, err: String): JSONObject {
        val uidOk = s.userId.length > 2
        val tokOk = s.userToken.length > 2
        return JSONObject()
            .put("ok", uidOk && tokOk)
            .put("userId", if (uidOk) "✓" else "✗")
            .put("token", if (tokOk) "✓" else "✗")
            .put("ready", s.ready)
            .put("usingSeed", s.usesSeed)
            .put("note", if (s.usesSeed) "semilla prestada (la activación real v8/active no funcionó)" else "")
            .put("lastError", err.ifEmpty { s.lastError })
            .put("error", if (uidOk && tokOk) "" else err.ifEmpty { "sesion-incompleta" })
    }

    companion object {
        private const val HTTP_TIMEOUT_MS = 4_000L
        private const val MAX_HOSTS = 4
        private const val HOST_DEADLINE_MS = 9_000L
        private const val PROVIDER_DEADLINE_MS = 4_000L
        private const val LAYER_DEADLINE_MS = 5_000L
        private val IPV4_EXTRACT_RE = Regex("\\d+\\.\\d+\\.\\d+\\.\\d+")
    }
}
