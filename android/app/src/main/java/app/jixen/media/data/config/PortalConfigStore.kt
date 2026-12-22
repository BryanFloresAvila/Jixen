package app.jixen.media.data.config

import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.domain.model.RemoteConfig
import app.jixen.media.domain.model.RemoteConfigStatus
import app.jixen.media.domain.repository.ConfigRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList

data class RuntimeProtocolConfig(
    val keyHex: String,
    val hosts: List<String>,
    val portalCode: String,
    val appId: String,
    val apkVersion: String,
    val apkVerHeader: String,
    val spkgVer: String,
    val clientMetaSalt: String,
    val sntokenSalt: String,
    val uaCdn: String,
    val kinoSeedUrl: String,
    val kinoBearerDefault: String,
    val seedUrls: List<String>,
    val rootCodes: Map<String, String>,
)

class PortalConfigStore(
    private val fileStore: JsonFileStore,
    private val httpClientProvider: () -> OkHttpClient,
    private val onProtocolChanged: (() -> Unit)? = null,
) : ConfigRepository {

    private val lock = Any()
    private val refreshMutex = Mutex()
    private val hosts = CopyOnWriteArrayList(DEFAULT_HOSTS)

    @Volatile
    private var keyHex: String = DEFAULT_KEY_HEX
    @Volatile
    private var portalCode: String = DEFAULT_PORTAL_CODE
    @Volatile
    private var appId: String = DEFAULT_APP_ID
    @Volatile
    private var apkVersion: String = DEFAULT_APK_VERSION
    @Volatile
    private var apkVerHeader: String = DEFAULT_APK_VER_HEADER
    @Volatile
    private var spkgVer: String = DEFAULT_SPKG_VER
    @Volatile
    private var clientMetaSalt: String = DEFAULT_CLIENT_META_SALT
    @Volatile
    private var sntokenSalt: String = DEFAULT_SNTOKEN_SALT
    @Volatile
    private var uaCdn: String = DEFAULT_UA_CDN
    @Volatile
    private var kinoSeedUrl: String = DEFAULT_KINO_SEED_URL
    @Volatile
    private var kinoBearerDefault: String = DEFAULT_KINO_BEARER_DEFAULT
    @Volatile
    private var seedUrls: List<String> = DEFAULT_SEED_URLS
    @Volatile
    private var rootCodes: Map<String, String> = DEFAULT_ROOT_CODES

    @Volatile
    private var currentConfig: RemoteConfig? = null
    @Volatile
    private var loaded: Boolean = false
    @Volatile
    private var source: String = ""
    @Volatile
    private var updatedAt: String = ""
    @Volatile
    private var version: String = ""
    @Volatile
    private var lastError: String = ""

    @Volatile
    private var preferredHost: String = ""

    init {
        loadFromCache()
    }

    fun snapshot(): RuntimeProtocolConfig = synchronized(lock) {
        RuntimeProtocolConfig(
            keyHex = keyHex,
            hosts = hosts.toList(),
            portalCode = portalCode,
            appId = appId,
            apkVersion = apkVersion,
            apkVerHeader = apkVerHeader,
            spkgVer = spkgVer,
            clientMetaSalt = clientMetaSalt,
            sntokenSalt = sntokenSalt,
            uaCdn = uaCdn,
            kinoSeedUrl = kinoSeedUrl,
            kinoBearerDefault = kinoBearerDefault,
            seedUrls = seedUrls.toList(),
            rootCodes = rootCodes.toMap(),
        )
    }

    fun orderedHosts(): List<String> {
        val all = hosts.toList()
        val pref = preferredHost
        if (pref.isEmpty() || !all.contains(pref)) return all
        return listOf(pref) + all.filter { it != pref }
    }

    fun markHostSuccess(host: String) {
        preferredHost = host
        synchronized(lock) {
            val idx = hosts.indexOf(host)
            if (idx > 0) {
                hosts.removeAt(idx)
                hosts.add(0, host)
            }
        }
    }

    fun markHostFailure(host: String) {
        if (preferredHost == host) preferredHost = ""
        synchronized(lock) {
            val idx = hosts.indexOf(host)
            if (idx >= 0 && hosts.size > 1) {
                hosts.removeAt(idx)
                hosts.add(host)
            }
        }
    }

    fun rootCode(root: String): String = rootCodes[root] ?: rootCodes["movies"] ?: "masnew_movies"

    fun hasRoot(root: String): Boolean = rootCodes.containsKey(root)

    override fun getCurrent(): RemoteConfig? = currentConfig

    override fun status(): RemoteConfigStatus {
        val cfg = currentConfig
        return RemoteConfigStatus(
            loaded = loaded,
            source = source,
            updatedAt = updatedAt,
            version = version,
            apkVersion = cfg?.apkVersion ?: apkVersion,
            hostsCount = cfg?.hosts?.size ?: hosts.size,
            seedUrlsCount = cfg?.seedUrls?.size ?: seedUrls.size,
            lastError = lastError,
        )
    }

    override suspend fun refresh(): Result<RemoteConfig> = refreshMutex.withLock {
        withContext(Dispatchers.IO) {
            var lastFailure: Throwable? = null
            val client = httpClientProvider()
            for (rawUrl in REMOTE_URLS) {
                val sep = if (rawUrl.contains('?')) '&' else '?'
                val url = "$rawUrl${sep}_t=${System.currentTimeMillis()}"
                val req = Request.Builder()
                    .url(url)
                    .header("User-Agent", "Jixen/1.0")
                    .header("Accept", "application/json")
                    .header("Cache-Control", "no-cache")
                    .build()
                try {
                    client.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) {
                            throw IllegalStateException("remote-config HTTP ${resp.code}")
                        }
                        val body = resp.body?.string().orEmpty()
                        val json = JSONObject(body)
                        val cfg = parseConfig(json)
                        if (isValid(cfg)) {
                            record(cfg, rawUrl)
                            apply(cfg)
                            fileStore.writeObject(CACHE_FILE, json)
                            return@withContext Result.success(cfg)
                        }
                        throw IllegalStateException("remote-config JSON inválido")
                    }
                } catch (t: Throwable) {
                    lastFailure = t
                }
            }
            val err = lastFailure ?: IllegalStateException("remote-config no disponible")
            lastError = err.message ?: err.javaClass.simpleName
            Result.failure(err)
        }
    }

    private fun loadFromCache() {
        val json = fileStore.readObject(CACHE_FILE) ?: return
        val cfg = parseConfig(json)
        if (isValid(cfg)) {
            record(cfg, "cache:$CACHE_FILE")
            apply(cfg)
        }
    }

    private fun record(cfg: RemoteConfig, src: String) {
        currentConfig = cfg
        loaded = true
        source = src
        updatedAt = cfg.updatedAt
        version = cfg.upstreamVersion.ifEmpty { cfg.version }
        lastError = ""
    }

    private fun isValid(cfg: RemoteConfig): Boolean =
        cfg.hosts.isNotEmpty() || cfg.apkVersion.isNotEmpty() ||
            cfg.keyHex.isNotEmpty() || cfg.seedUrls.isNotEmpty()

    private fun apply(cfg: RemoteConfig) {
        var sessionDirty = false
        synchronized(lock) {
            if (HEX48_RE.matches(cfg.keyHex) && cfg.keyHex != keyHex) {
                keyHex = cfg.keyHex
                sessionDirty = true
            }
            val cleanHosts = cfg.hosts.map { it.trim() }.filter { it.isNotEmpty() }
            if (cleanHosts.isNotEmpty()) {
                hosts.clear()
                hosts.addAll(cleanHosts)
            }
            if (cfg.portalCode.isNotBlank()) portalCode = cfg.portalCode.trim()
            if (cfg.appId.isNotBlank()) appId = cfg.appId.trim()
            if (DIGITS_RE.matches(cfg.apkVersion) && cfg.apkVersion != apkVersion) {
                apkVersion = cfg.apkVersion
                apkVerHeader = cfg.apkVerHeader.ifBlank { cfg.apkVersion }
                sessionDirty = true
            }
            if (cfg.apkVerHeader.isNotBlank()) apkVerHeader = cfg.apkVerHeader.trim()
            if (cfg.spkgVer.isNotBlank()) spkgVer = cfg.spkgVer
            if (cfg.clientMetaSalt.isNotBlank()) clientMetaSalt = cfg.clientMetaSalt
            if (cfg.sntokenSalt.isNotBlank()) sntokenSalt = cfg.sntokenSalt
            if (cfg.uaCdn.isNotBlank()) uaCdn = cfg.uaCdn
            if (cfg.kinoSeedUrl.isNotBlank()) kinoSeedUrl = cfg.kinoSeedUrl
            if (cfg.kinoBearer.isNotBlank()) kinoBearerDefault = cfg.kinoBearer
            val cleanSeeds = cfg.seedUrls.map { it.trim() }.filter {
                it.startsWith("http://", ignoreCase = true) ||
                    it.startsWith("https://", ignoreCase = true)
            }
            if (cleanSeeds.isNotEmpty()) seedUrls = cleanSeeds
            if (cfg.rootCodes.isNotEmpty()) {
                val merged = rootCodes.toMutableMap()
                merged.putAll(cfg.rootCodes)
                rootCodes = merged
            }
        }
        if (sessionDirty) {
            onProtocolChanged?.invoke()
        }
    }

    private fun parseConfig(json: JSONObject): RemoteConfig {
        fun stringList(arr: JSONArray?): List<String> {
            if (arr == null) return emptyList()
            val out = ArrayList<String>(arr.length())
            for (i in 0 until arr.length()) {
                val v = arr.optString(i, "").trim()
                if (v.isNotEmpty()) out.add(v)
            }
            return out
        }

        val rootMap = LinkedHashMap<String, String>()
        json.optJSONObject("rootCodes")?.let { rc ->
            val keys = rc.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = rc.optString(k, "")
                if (v.isNotEmpty()) rootMap[k] = v
            }
        }

        return RemoteConfig(
            version = json.optString("version", ""),
            upstreamVersion = json.optString("upstreamVersion", ""),
            apkVersion = json.optString("apkVersion", ""),
            apkVerHeader = json.optString("apkVerHeader", ""),
            updatedAt = json.optString("updatedAt", ""),
            keyHex = json.optString("keyHex", ""),
            hosts = stringList(json.optJSONArray("hosts")),
            portalCode = json.optString("portalCode", ""),
            appId = json.optString("appId", ""),
            spkgVer = json.optString("spkgVer", ""),
            clientMetaSalt = json.optString("clientMetaSalt", ""),
            sntokenSalt = json.optString("sntokenSalt", ""),
            uaCdn = json.optString("uaCdn", ""),
            kinoSeedUrl = json.optString("kinoSeedUrl", ""),
            kinoBearer = json.optString("kinoBearer", ""),
            seedUrls = stringList(json.optJSONArray("seedUrls")),
            rootCodes = rootMap,
        )
    }

    companion object {
        const val CACHE_FILE = "jixen-remote-config.json"
        const val REFRESH_INTERVAL_MS = 6L * 3600L * 1000L

        const val DEFAULT_KEY_HEX = "db5ddfdb869cff5e1beffe1cd37fdadb4f7fdfcdde69dd5b"
        const val DEFAULT_PORTAL_CODE = "masnew"
        const val DEFAULT_APP_ID = "com.android.msandroid"
        const val DEFAULT_APK_VERSION = "49920"
        const val DEFAULT_APK_VER_HEADER = "49920"
        const val DEFAULT_SPKG_VER = "2024-12-06 10:43:45_33_13_"
        const val DEFAULT_CLIENT_META_SALT = "213f24ac-14b7-4c03-a209-383ead1b014f"
        const val DEFAULT_SNTOKEN_SALT = "ntFT65w6itH!lHCPw7D=@qnsFC5adD28"
        const val DEFAULT_UA_CDN = "Ranger/4.9.4-17294ac0"
        const val DEFAULT_USER_AGENT = "okhttp/3.12.12"
        const val FIXED_MAC = "02:00:00:00:00:00"
        const val FIXED_RESERVE1 = "583442714b345572434a4d5769637461545a735936413d3d"
        const val FIXED_DRM_ID = "0iSGEyv2EqiS/nqI/I3hqdu12irw5Q3/uqrWvRFx9bM="
        const val DEFAULT_KINO_SEED_URL = "https://x.xkplugins.site/seed"
        const val DEFAULT_KINO_BEARER_DEFAULT = "UPdTgzYTsjit9K1MvT_KbCMnXOLOXeeWn3fYzluESfY"

        val DEFAULT_HOSTS = listOf(
            "edastu.udigkkrc.com",
            "brkhzs.udigkkrc.com",
            "mptec.dhkrxuzcy.com",
            "ftmrmy.jdfey0cd.com",
            "fuxok.nguvmqhpk.com",
            "eajmnp.hcgv1dt8.com",
            "hinumz.a878kkoyc.com",
            "krdwvd.swcaw7qx.com",
            "osuhk.m3x8o50te.com",
            "oogoy.f30c96w8.com",
        )

        val DEFAULT_SEED_URLS = listOf(
            "https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/seeds.json",
            "https://cdn.jsdelivr.net/gh/BryanFloresAvila/xuper-tizen-tv@main/seeds.json",
        )

        val DEFAULT_ROOT_CODES = mapOf(
            "featured" to "masnew_featured",
            "movies" to "masnew_movies",
            "series" to "masnew_series",
            "anime" to "masnew_anime",
            "kids" to "masnew_kids",
            "free" to "masnew_free",
            "explore" to "masnew_explorar",
        )

        val ROOT_CATEGORY = mapOf(
            "featured" to "destacado",
            "movies" to "pelicula",
            "series" to "serie",
            "anime" to "anime",
            "kids" to "infantil",
            "free" to "gratis",
            "explore" to "explorar",
        )

        private val REMOTE_URLS = listOf(
            "https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/remote-config.json",
            "https://cdn.jsdelivr.net/gh/BryanFloresAvila/xuper-tizen-tv@main/remote-config.json",
        )

        private val HEX48_RE = Regex("^[0-9a-fA-F]{48}$")
        private val DIGITS_RE = Regex("^\\d+$")
    }
}
