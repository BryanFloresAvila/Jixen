package app.jixen.media.data.config

import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.domain.model.SeedCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject

class SeedStore(
    private val fileStore: JsonFileStore,
    private val configStore: PortalConfigStore,
    private val errorRing: ErrorRingBuffer,
    private val httpClientProvider: () -> OkHttpClient,
    private val fallbackAssetReader: (() -> String?)? = null,
) {
    private val lock = Any()
    private val refreshMutex = Mutex()

    private var pool: MutableList<SeedCredential> = ArrayList()
    private var deadSeeds: MutableMap<String, Long> = HashMap()

    @Volatile
    private var seedsAt: Long = 0L
    @Volatile
    private var lastFailureAt: Long = 0L
    @Volatile
    private var lastError: String = ""
    @Volatile
    private var kinoBearer: String = configStore.snapshot().kinoBearerDefault

    init {
        loadFromDisk()
    }

    fun setKinoBearer(bearer: String) {
        val clean = bearer.trim()
        if (clean.isEmpty()) return
        kinoBearer = clean
        fileStore.writeObject(BEARER_FILE, JSONObject().put("bearer", clean))
    }

    fun markDead(seed: SeedCredential) {
        val id = seed.identity()
        if (id.isEmpty() || id == "|") return
        synchronized(lock) {
            deadSeeds[id] = System.currentTimeMillis()
            val trimmed = deadSeeds.entries
                .sortedByDescending { it.value }
                .take(SEED_MAX)
                .associate { it.key to it.value }
            deadSeeds = HashMap(trimmed)
            val json = JSONObject()
            for ((k, v) in deadSeeds) json.put(k, v)
            fileStore.writeObject(DEAD_FILE, json)
        }
    }

    fun clearDeadSeeds() {
        synchronized(lock) {
            deadSeeds.clear()
        }
        fileStore.delete(DEAD_FILE)
    }

    fun usableCount(): Int = usableSeeds(allowExpiring = false).size

    fun status(): JSONObject {
        val now = System.currentTimeMillis()
        val deadCount = synchronized(lock) {
            deadSeeds.values.count { now - it < DEAD_SEED_MS }
        }
        return JSONObject()
            .put("poolSize", synchronized(lock) { pool.size })
            .put("usable", usableCount())
            .put("dead", deadCount)
            .put("updatedAt", seedsAt)
            .put("lastError", lastError)
    }

    suspend fun rescueSeed(excluded: MutableSet<String>): SeedCredential? {
        val fresh = synchronized(lock) {
            pool.isNotEmpty() && seedsAt > 0L && (System.currentTimeMillis() - seedsAt < SEED_POOL_FRESH_MS)
        }
        if (!fresh || usableCount() < SEED_LOW_POOL) {
            refreshSeeds()
        }
        val picked = pickSeed(excluded) ?: return null
        excluded.add(picked.identity())
        return picked
    }

    fun pickSeed(excluded: Set<String>): SeedCredential? {
        var candidates = usableSeeds(allowExpiring = false)
        if (candidates.isEmpty()) candidates = usableSeeds(allowExpiring = true)
        if (candidates.isEmpty() && synchronized(lock) { pool.isNotEmpty() }) {
            clearDeadSeeds()
            candidates = usableSeeds(allowExpiring = true)
        }
        if (candidates.isEmpty()) return null
        val shuffled = candidates.shuffled()
        return shuffled.firstOrNull { !excluded.contains(it.identity()) }
    }

    suspend fun refreshSeeds(force: Boolean = false): Boolean = refreshMutex.withLock {
        val now = System.currentTimeMillis()
        if (!force) {
            val hasPool = synchronized(lock) { pool.isNotEmpty() }
            if (hasPool && seedsAt > 0L && now - seedsAt < SEED_REFRESH_COOLDOWN_MS) return@withLock false
            if (lastFailureAt > 0L && now - lastFailureAt < SEED_FAILED_COOLDOWN_MS) return@withLock false
        }

        withContext(Dispatchers.IO) {
            val kino = fetchKinoSeed()
            if (kino != null && kino.isNotEmpty()) {
                storeSeeds(kino)
                lastFailureAt = 0L
                lastError = ""
                return@withContext true
            }

            val cfg = configStore.snapshot()
            val client = httpClientProvider()
            var errMsg = ""
            for (baseUrl in cfg.seedUrls) {
                val sep = if (baseUrl.contains('?')) '&' else '?'
                val url = "$baseUrl${sep}_t=${System.currentTimeMillis()}"
                val req = Request.Builder()
                    .url(url)
                    .header("User-Agent", "Jixen/1.0")
                    .build()
                try {
                    client.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) throw IllegalStateException("semillas HTTP ${resp.code}")
                        val raw = resp.body?.string().orEmpty()
                        val list = parseSeedsJson(raw)
                        if (list.isEmpty()) throw IllegalStateException("lista de semillas vacía")
                        storeSeeds(list)
                        lastFailureAt = 0L
                        lastError = ""
                        return@withContext true
                    }
                } catch (t: Throwable) {
                    errMsg = t.message ?: t.javaClass.simpleName
                }
            }
            lastFailureAt = System.currentTimeMillis()
            lastError = errMsg.ifEmpty { "semillas no disponibles" }
            errorRing.record("provider.seeds", lastError)
            false
        }
    }

    private fun fetchKinoSeed(): List<SeedCredential>? {
        val bearer = kinoBearer.trim()
        if (bearer.isEmpty()) return null
        val seedUrl = configStore.snapshot().kinoSeedUrl
        val req = Request.Builder()
            .url(seedUrl)
            .header("Authorization", "Bearer $bearer")
            .header("Content-Type", "application/json")
            .header("X-Plugin-Version", "3.1.1")
            .header("User-Agent", "okhttp/4.12.0")
            .build()
        return try {
            httpClientProvider().newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val json = JSONObject(resp.body?.string().orEmpty())
                val s = json.optJSONObject("seed") ?: return null
                val uid = s.optString("userId", "").trim()
                val tok = s.optString("userToken", "").trim()
                if (uid.isEmpty() || tok.isEmpty()) return null
                val expiresMs = json.optLong("expires_at", 0L)
                val expSec = if (expiresMs > 0L) expiresMs / 1000L else (System.currentTimeMillis() / 1000L) + 28800L
                listOf(
                    SeedCredential(
                        userId = uid,
                        userToken = tok,
                        sn = s.optString("sn", "").trim().lowercase(),
                        customer = s.optString("customer", "").trim(),
                        jwtToken = s.optString("jwtToken", "").trim(),
                        exp = expSec,
                    )
                )
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun usableSeeds(allowExpiring: Boolean): List<SeedCredential> {
        val now = System.currentTimeMillis()
        return synchronized(lock) {
            pool.filter { seed ->
                if (seed.userId.isBlank() || seed.userToken.isBlank()) return@filter false
                val deadAt = deadSeeds[seed.identity()]
                if (deadAt != null && now - deadAt < DEAD_SEED_MS) return@filter false
                if (!allowExpiring && seed.exp > 0L && (seed.exp * 1000L - now) < SEED_MIN_LIFE_MS) {
                    return@filter false
                }
                true
            }
        }
    }

    private fun storeSeeds(incoming: List<SeedCredential>) {
        val now = System.currentTimeMillis()
        synchronized(lock) {
            val seen = HashSet<String>()
            val fresh = ArrayList<SeedCredential>()
            val expiring = ArrayList<SeedCredential>()
            val combined = incoming + pool
            for (u in combined) {
                val uid = u.userId.trim()
                val tok = u.userToken.trim()
                if (uid.isEmpty() || tok.isEmpty()) continue
                val key = "$uid|${tok.takeLast(6)}"
                if (!seen.add(key)) continue
                val clean = u.copy(userId = uid, userToken = tok, sn = u.sn.trim().lowercase())
                if (clean.exp > 0L && clean.exp * 1000L - now < SEED_MIN_LIFE_MS) {
                    expiring.add(clean)
                } else {
                    fresh.add(clean)
                }
            }
            val merged = (if (fresh.size >= SEED_MAX) fresh else fresh + expiring)
                .shuffled()
                .take(SEED_MAX)
            pool = merged.toMutableList()
            seedsAt = now

            val arr = JSONArray()
            for (s in pool) {
                arr.put(
                    JSONObject()
                        .put("userId", s.userId)
                        .put("userToken", s.userToken)
                        .put("sn", s.sn)
                        .apply {
                            if (s.customer.isNotEmpty()) put("customer", s.customer)
                            if (s.jwtToken.isNotEmpty()) put("jwtToken", s.jwtToken)
                            if (s.exp > 0L) put("exp", s.exp)
                        }
                )
            }
            fileStore.writeObject(SEED_FILE, JSONObject().put("at", seedsAt).put("seeds", arr))
        }
    }

    private fun loadFromDisk() {
        fileStore.readObject(BEARER_FILE)?.optString("bearer", "")?.trim()?.let {
            if (it.isNotEmpty()) kinoBearer = it
        }
        fileStore.readObject(SEED_FILE)?.let { obj ->
            val arr = obj.optJSONArray("seeds")
            val parsed = parseSeedsArray(arr)
            if (parsed.isNotEmpty()) {
                pool = parsed.toMutableList()
                seedsAt = obj.optLong("at", 0L)
            }
        }
        if (pool.isEmpty()) {
            val rawFallback = fallbackAssetReader?.invoke()
            if (!rawFallback.isNullOrBlank()) {
                val parsed = parseSeedsJson(rawFallback)
                if (parsed.isNotEmpty()) {
                    pool = parsed.toMutableList()
                    seedsAt = 0L
                }
            }
        }
        fileStore.readObject(DEAD_FILE)?.let { obj ->
            val keys = obj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = obj.optLong(k, 0L)
                if (v > 0L) deadSeeds[k] = v
            }
        }
    }

    private fun parseSeedsJson(raw: String): List<SeedCredential> = try {
        val trimmed = raw.trim()
        val arr = if (trimmed.startsWith("[")) {
            JSONArray(trimmed)
        } else {
            JSONObject(trimmed).optJSONArray("seeds")
        }
        parseSeedsArray(arr)
    } catch (_: Throwable) {
        emptyList()
    }

    private fun parseSeedsArray(arr: JSONArray?): List<SeedCredential> {
        if (arr == null) return emptyList()
        val out = ArrayList<SeedCredential>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val uid = o.optString("userId", "").trim()
            val tok = o.optString("userToken", "").trim()
            if (uid.isEmpty() || tok.isEmpty()) continue
            out.add(
                SeedCredential(
                    userId = uid,
                    userToken = tok,
                    sn = o.optString("sn", "").trim().lowercase(),
                    customer = o.optString("customer", "").trim(),
                    jwtToken = o.optString("jwtToken", "").trim(),
                    exp = o.optLong("exp", 0L),
                )
            )
        }
        return out
    }

    companion object {
        private const val BEARER_FILE = "jixen-bearer.json"
        private const val SEED_FILE = "jixen-seeds.json"
        private const val DEAD_FILE = "jixen-seeds-dead.json"

        private const val SEED_MAX = 200
        private const val SEED_MIN_LIFE_MS = 300_000L
        private const val SEED_LOW_POOL = 10
        private const val SEED_POOL_FRESH_MS = 600_000L
        private const val SEED_REFRESH_COOLDOWN_MS = 10_000L
        private const val SEED_FAILED_COOLDOWN_MS = 30_000L
        private const val DEAD_SEED_MS = 21_600_000L
    }
}
