package app.jixen.media.data.portal

import app.jixen.media.data.config.PortalConfigStore
import app.jixen.media.data.network.DohDnsResolver
import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.domain.crypto.PortalCipher
import app.jixen.media.domain.model.PortalApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class PortalApiClient(
    private val configStore: PortalConfigStore,
    private val httpFactory: HttpClientFactory,
    private val dnsResolver: DohDnsResolver,
) {
    private val rateMutex = Mutex()

    @Volatile
    private var lastCallAt: Long = 0L

    private val portalClient by lazy {
        httpFactory.client().newBuilder()
            .connectTimeout(HOST_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .readTimeout(HOST_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .writeTimeout(HOST_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .build()
    }

    suspend fun post(path: String, body: JSONObject, urgent: Boolean = false): JSONObject {
        if (!urgent) {
            rateMutex.withLock {
                val wait = (lastCallAt + RATE_MS) - System.currentTimeMillis()
                if (wait > 0) delay(wait)
                lastCallAt = System.currentTimeMillis()
            }
        } else {
            lastCallAt = System.currentTimeMillis()
        }

        val cfg = configStore.snapshot()
        val encrypted = PortalCipher.encryptBody(body.toString(), cfg.keyHex)
        val hosts = configStore.orderedHosts()
        if (hosts.isEmpty()) throw IllegalStateException("$path: sin hosts configurados")

        return raceHosts(path, encrypted, hosts, cfg.appId, cfg.apkVerHeader, cfg.spkgVer, cfg.clientMetaSalt, cfg.keyHex)
    }

    private suspend fun raceHosts(
        path: String,
        encryptedBody: String,
        hosts: List<String>,
        appId: String,
        apkVerHeader: String,
        spkgVer: String,
        clientMetaSalt: String,
        keyHex: String,
    ): JSONObject = withContext(Dispatchers.IO) {
        val result = CompletableDeferred<JSONObject>()
        val jobs = ArrayList<Job>()
        val lock = Any()
        var pending = 0
        var launchIdx = 0
        var lastErr: Throwable? = null
        val supervisor = SupervisorJob()

        fun completeIfExhausted() {
            synchronized(lock) {
                if (!result.isCompleted && launchIdx >= hosts.size && pending <= 0) {
                    result.completeExceptionally(
                        lastErr ?: IllegalStateException("$path: el portal no respondió")
                    )
                }
            }
        }

        fun launchAttempt(host: String, useHttp: Boolean) {
            synchronized(lock) {
                if (result.isCompleted) return
                pending++
            }
            val job = launch(supervisor + Dispatchers.IO) {
                try {
                    val data = executeSingle(
                        path = path,
                        host = host,
                        useHttp = useHttp,
                        encryptedBody = encryptedBody,
                        appId = appId,
                        apkVerHeader = apkVerHeader,
                        spkgVer = spkgVer,
                        clientMetaSalt = clientMetaSalt,
                        keyHex = keyHex,
                    )
                    configStore.markHostSuccess(host)
                    result.complete(data)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: PortalApiException) {
                    result.completeExceptionally(e)
                } catch (t: Throwable) {
                    synchronized(lock) {
                        if (lastErr !is PortalApiException) lastErr = t
                    }
                    configStore.markHostFailure(host)
                    dnsResolver.clearCache(host)
                } finally {
                    synchronized(lock) { pending-- }
                    completeIfExhausted()
                }
            }
            synchronized(lock) { jobs.add(job) }
        }

        val scheduler = launch(supervisor + Dispatchers.IO) {
            while (launchIdx < hosts.size && !result.isCompleted) {
                val host = hosts[launchIdx++]
                launchAttempt(host, useHttp = false)
                // Delayed plaintext HTTP fallback in case ISP filters TLS/SNI.
                launch(supervisor + Dispatchers.IO) {
                    delay(HTTP_FALLBACK_DELAY_MS)
                    if (!result.isCompleted) {
                        launchAttempt(host, useHttp = true)
                    }
                }
                if (launchIdx < hosts.size) {
                    delay(HOST_HEDGE_MS)
                }
            }
        }

        try {
            result.await()
        } finally {
            scheduler.cancel()
            supervisor.cancel()
        }
    }

    private fun executeSingle(
        path: String,
        host: String,
        useHttp: Boolean,
        encryptedBody: String,
        appId: String,
        apkVerHeader: String,
        spkgVer: String,
        clientMetaSalt: String,
        keyHex: String,
    ): JSONObject {
        val scheme = if (useHttp) "http" else "https"
        val trace = PortalCipher.randomUuidV4()
        val meta = PortalCipher.md5Hex(trace + clientMetaSalt)
        val url = "$scheme://$host/api/portalCore/$path"

        val req = Request.Builder()
            .url(url)
            .post(encryptedBody.toRequestBody(CONTENT_TYPE))
            .header("apk", appId)
            .header("apkVer", apkVerHeader)
            .header("spkgVer", spkgVer)
            .header("X-Request-Trace", trace)
            .header("X-Client-Meta", meta)
            .header("User-Agent", PortalConfigStore.DEFAULT_USER_AGENT)
            .build()

        portalClient.newCall(req).execute().use { resp ->
            val raw = resp.body?.string().orEmpty()
            val envelope = try {
                JSONObject(raw)
            } catch (_: Throwable) {
                throw IllegalStateException("$path: respuesta no JSON (${resp.code}) en $host")
            }

            val returnCode = if (envelope.isNull("returnCode")) "" else envelope.optString("returnCode", "")
            if (returnCode.isNotEmpty() && returnCode != "0") {
                val msg = envelope.optString("errorMessage", "")
                throw PortalApiException(returnCode, "$path -> $returnCode $msg")
            }

            val dataField = envelope.opt("data")
            return when {
                dataField is String && dataField.isNotEmpty() -> {
                    val decrypted = PortalCipher.decryptBlob(dataField, keyHex)
                    JSONObject(decrypted)
                }
                dataField is JSONObject -> dataField
                else -> envelope
            }
        }
    }

    companion object {
        private const val RATE_MS = 120L
        private const val HOST_TIMEOUT_MS = 6_000L
        private const val HOST_HEDGE_MS = 1_500L
        private const val HTTP_FALLBACK_DELAY_MS = 1_200L
        private val CONTENT_TYPE = "application/json;charset=utf-8".toMediaType()
    }
}
