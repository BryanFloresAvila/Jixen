package app.jixen.media.data.portal

import android.util.Log
import app.jixen.media.data.config.PortalConfigStore
import app.jixen.media.data.config.SeedStore
import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.data.network.DohDnsResolver
import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.domain.crypto.PortalCipher
import app.jixen.media.domain.model.PortalApiException
import app.jixen.media.domain.model.PortalSession
import app.jixen.media.domain.model.SeedCredential
import app.jixen.media.domain.repository.SessionRepository
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject

class SessionManager(
    private val apiClient: PortalApiClient,
    private val configStore: PortalConfigStore,
    private val seedStore: SeedStore,
    private val fileStore: JsonFileStore,
    private val errorRing: ErrorRingBuffer,
    private val dnsResolver: DohDnsResolver,
) : SessionRepository {

    private val mutex = Mutex()

    @Volatile
    private var session: PortalSession = PortalSession()

    @Volatile
    private var activationTries: Int = 0

    init {
        loadStoredSession()
    }

    override fun current(): PortalSession = session

    override fun invalidate(reason: String) {
        session = session.copy(
            ready = false,
            at = 0L,
            lastError = reason.ifEmpty { session.lastError },
        )
    }

    override fun resetAfterLiveFailure() {
        session = PortalSession()
        clearStoredSession()
    }

    override fun adoptSeed(seed: SeedCredential) {
        val currentErr = session.lastError
        session = PortalSession(
            sn = seed.sn.trim().lowercase(),
            userId = seed.userId.trim(),
            userToken = seed.userToken.trim(),
            snToken = "",
            ready = true,
            seed = seed,
            usesSeed = true,
            isShared = false,
            at = System.currentTimeMillis(),
            lastError = currentErr.ifEmpty { "activación real no disponible: usando semilla" },
        )
        saveStoredSession()
    }

    override fun setManualSession(userId: String, userToken: String, sn: String): Boolean {
        val uid = userId.trim()
        val tok = userToken.trim()
        if (uid.isEmpty() || tok.isEmpty()) return false
        session = PortalSession(
            sn = sn.trim().ifEmpty { session.sn }.lowercase(),
            userId = uid,
            userToken = tok,
            snToken = "",
            ready = true,
            seed = null,
            usesSeed = false,
            isShared = false,
            at = System.currentTimeMillis(),
            lastError = "",
        )
        saveStoredSession()
        return true
    }

    override suspend fun ensureSession(force: Boolean): PortalSession = mutex.withLock {
        if (force) {
            session = PortalSession()
            activationTries = 0
        }
        val cur = session
        val now = System.currentTimeMillis()
        if (cur.ready && cur.userId.isNotEmpty() && cur.userToken.isNotEmpty()) {
            if (cur.at == 0L || now - cur.at < SESSION_MAX_AGE_MS) {
                return@withLock cur
            }
            session = cur.copy(ready = false)
        }

        var lastErr: Throwable? = null
        while (activationTries < 3) {
            try {
                val activated = activateDevice()
                activationTries = 0
                session = activated
                saveStoredSession()
                claimTrialAfterActivation()
                return@withLock session
            } catch (e: PortalApiException) {
                lastErr = e
                recordSessionError(e)
                break
            } catch (t: Throwable) {
                lastErr = t
                recordSessionError(t)
                activationTries++
                if (activationTries >= 2) break
                dnsResolver.clearCache()
                delay(400L)
            }
        }

        // Fallback 1: shared account login.
        try {
            val shared = performSharedLogin()
            activationTries = 0
            session = shared
            saveStoredSession()
            return@withLock shared
        } catch (_: Throwable) {
        }

        // Fallback 2: seed rescue.
        val excluded = HashSet<String>()
        session.seed?.let { excluded.add(it.identity()) }
        val seed = seedStore.rescueSeed(excluded)
        if (seed != null) {
            adoptSeed(seed)
            return@withLock session
        }

        activationTries = 0
        throw lastErr ?: IllegalStateException("sin semilla utilizable")
    }

    override suspend fun loginSharedAccount(): PortalSession = mutex.withLock {
        val shared = performSharedLogin()
        activationTries = 0
        session = shared
        saveStoredSession()
        shared
    }

    override suspend fun resetIdentity(): PortalSession {
        mutex.withLock {
            clearStoredSession()
            seedStore.clearDeadSeeds()
            session = PortalSession()
            activationTries = 0
        }
        return ensureSession(force = true)
    }

    suspend fun callPortal(
        path: String,
        payload: JSONObject,
        baseFields: Boolean = true,
        urgent: Boolean = false,
    ): JSONObject {
        var sessionRetried = false
        var sharedRetried = false
        var seedTries = 0
        val triedSeeds = HashSet<String>()

        while (true) {
            val req = buildRequestBody(payload, baseFields)
            try {
                return apiClient.post(path, req, urgent = urgent)
            } catch (e: Throwable) {
                val code = (e as? PortalApiException)?.portalCode.orEmpty()
                val msg = e.message.orEmpty()
                val isDeadSession = SESSION_DEAD.contains(code)
                val isVersionBlocked = code == "portal200001" || VERSION_BLOCK_RE.containsMatchIn(msg)
                val isAuthMsg = AUTH_ERROR_RE.containsMatchIn(msg)

                if (baseFields && !isVersionBlocked &&
                    (code == "aaa100028" || code == "aaa100027" || isDeadSession || isAuthMsg) &&
                    !sessionRetried
                ) {
                    if (isDeadSession && session.usesSeed) {
                        session.seed?.let { seedStore.markDead(it) }
                    }
                    session = PortalSession()
                    ensureSession(force = false)
                    sessionRetried = true
                    continue
                }

                if (baseFields &&
                    (code == GEO_BLOCKED || isVersionBlocked || isDeadSession || isAuthMsg) &&
                    seedTries < SEED_RESCUE_ROUNDS
                ) {
                    if ((isDeadSession || isVersionBlocked) && session.usesSeed) {
                        session.seed?.let { seedStore.markDead(it) }
                    }
                    if (session.usesSeed) {
                        session.seed?.let { triedSeeds.add(it.identity()) }
                    }
                    val rescued = seedStore.rescueSeed(triedSeeds)
                    if (rescued != null) {
                        adoptSeed(rescued)
                        seedTries++
                        sessionRetried = false
                        continue
                    }
                    if (!sharedRetried) {
                        sharedRetried = true
                        try {
                            loginSharedAccount()
                            continue
                        } catch (_: Throwable) {
                            session = PortalSession()
                            clearStoredSession()
                            throw e
                        }
                    }
                    session = PortalSession()
                    clearStoredSession()
                    throw e
                }

                if (isVersionBlocked || isDeadSession) {
                    session = PortalSession()
                    clearStoredSession()
                }
                throw e
            }
        }
    }

    private fun buildRequestBody(payload: JSONObject, baseFields: Boolean): JSONObject {
        val cfg = configStore.snapshot()
        val body = JSONObject()
        if (baseFields) {
            val cur = session
            body.put("portalCode", cfg.portalCode)
            body.put("userId", cur.userId)
            body.put("userToken", cur.userToken)
        }
        body.put("loginType", "2")
        body.put("appLanguage", "en")
        body.put("hardwareInfo", "ranchu")
        body.put("model", "sdk_gphone64_arm64")
        body.put("product", "sdk_gphone64_arm64")
        body.put("cpu", "arm64-v8a")
        body.put("B29", "")
        body.put("reserve1", PortalConfigStore.FIXED_RESERVE1)
        body.put("deviceToken", "")
        body.put("drmId", PortalConfigStore.FIXED_DRM_ID)
        body.put("sdkVer", 33)
        body.put("apkVersion", cfg.apkVersion)
        body.put("sysVersion", cfg.spkgVer)
        body.put("appId", cfg.appId)
        body.put("sn", session.sn)

        val keys = payload.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            body.put(k, payload.opt(k))
        }
        return body
    }

    private suspend fun activateDevice(): PortalSession {
        val cfg = configStore.snapshot()
        val fp = JSONObject()
            .put("board", "goldfish_arm64")
            .put("brand", "google")
            .put("cpuAbi", "arm64-v8a")
            .put("device", "emu64a")
            .put("diskInfo", "8GB")
            .put("display", "sdk_gphone64_arm64")
            .put("fingerprint", "google/sdk_gphone64_arm64/emu64a:14/UE1A.230829.036/11228894:user/release-keys")
            .put("hardware", "ranchu")
            .put("host", "abfarm")
            .put("manufacturer", "Google")
            .put("ramSize", "4GB")
            .put("romSize", "8GB")
            .put("tags", "release-keys")
            .put("verId", "")
            .put("androidId", PortalCipher.randomHex(8))
            .put("cpuId", PortalCipher.randomHex(8))
            .put("serialNumber", PortalCipher.randomHex(8))
            .put("etheMac", randomMac())
            .put("gatewayMac", randomMac())
            .put("wifiMac", randomMac())

        val snResp = apiClient.post("v3/snToken", buildRequestBody(fp, baseFields = false), urgent = true)
        val snToken = snResp.optString("snToken", "").trim()
        if (snToken.isEmpty()) throw IllegalStateException("el portal no devolvió snToken")
        val sn = snResp.optString("sn", "").trim().ifEmpty {
            PortalCipher.md5Hex(snToken + cfg.sntokenSalt)
        }.lowercase()

        val activePayload = JSONObject()
            .put("snToken", snToken)
            .put("authVersion", "")
            .put("authCode", "")
            .put("preCode", "")
            .put("macAddr", PortalConfigStore.FIXED_MAC)
            .put("reserve1", "")
            .put("openNum", 4)
            .put("channel", "default")
            .put("matadata", "")
            .put("signdata", "")

        val actResp = apiClient.post("v8/active", buildRequestBody(activePayload, baseFields = false), urgent = true)
        val userId = actResp.optString("userId", "").trim()
        val userToken = actResp.optString("userToken", "").trim()
        if (userToken.isEmpty()) throw IllegalStateException("el portal no activó el dispositivo")

        return PortalSession(
            sn = sn,
            userId = userId,
            userToken = userToken,
            snToken = snToken,
            ready = true,
            usesSeed = false,
            isShared = false,
            at = System.currentTimeMillis(),
            lastError = "",
        )
    }

    /**
     * Tras v8/active, reclamar la prueba gratuita de 3 días de la cuenta nueva.
     * Mismo paso que hace el provider JS; no debe tumbar la sesión si falla.
     */
    private suspend fun claimTrialAfterActivation() {
        try {
            val resp = apiClient.post(
                "v2/getFree",
                buildRequestBody(JSONObject(), baseFields = true),
                urgent = true,
            )
            val days = resp.optInt("authDays", 0)
            if (days > 0) {
                Log.i("JixenSession", "prueba gratuita reclamada: $days días (userId=${session.userId})")
            }
        } catch (t: Throwable) {
            errorRing.record("provider.session", "getFree: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    private suspend fun performSharedLogin(): PortalSession {
        val passHash = PortalCipher.md5Hex(SHARED_PASSWORD_RAW + SHARED_PASSWORD_SALT)
        val payload = JSONObject()
            .put("accountType", "2")
            .put("userName", SHARED_EMAIL)
            .put("password", passHash)
            .put("type", "1")
            .put("macAddr", PortalConfigStore.FIXED_MAC)
            .put("areaCode", "")
            .put("verificationCode", "")
            .put("verificationToken", "")
            .put("matadata", "")
            .put("signdata", "")
            .put("channel", "default")

        val resp = apiClient.post("v8/login", buildRequestBody(payload, baseFields = false), urgent = true)
        val uid = resp.optString("userId", "").trim()
        val tok = resp.optString("userToken", "").trim()
        if (uid.isEmpty() || tok.isEmpty()) throw IllegalStateException("login sin credenciales")

        return PortalSession(
            sn = resp.optString("sn", "").trim().ifEmpty { session.sn }.lowercase(),
            userId = uid,
            userToken = tok,
            jwtToken = resp.optString("jwtToken", "").trim(),
            ready = true,
            usesSeed = false,
            isShared = true,
            at = System.currentTimeMillis(),
            lastError = "",
        )
    }

    private fun recordSessionError(err: Throwable) {
        val msg = err.message ?: err.javaClass.simpleName
        session = session.copy(lastError = msg)
        errorRing.record("provider.session", msg)
    }

    private fun saveStoredSession() {
        val cur = session
        if (cur.userId.isEmpty() || cur.userToken.isEmpty() || cur.usesSeed) return
        fileStore.writeObject(
            SESSION_FILE,
            JSONObject()
                .put("sn", cur.sn)
                .put("userId", cur.userId)
                .put("userToken", cur.userToken)
                .put("snToken", cur.snToken)
                .put("isShared", cur.isShared)
                .put("at", if (cur.at > 0L) cur.at else System.currentTimeMillis())
        )
    }

    private fun loadStoredSession() {
        val obj = fileStore.readObject(SESSION_FILE) ?: return
        val uid = obj.optString("userId", "")
        val tok = obj.optString("userToken", "")
        val at = obj.optLong("at", 0L)
        if (uid.isEmpty() || tok.isEmpty() || at <= 0L) return
        if (System.currentTimeMillis() - at > SESSION_FILE_MS) return
        if (SESSION_DEAD.contains(uid)) return
        session = PortalSession(
            sn = obj.optString("sn", ""),
            userId = uid,
            userToken = tok,
            snToken = obj.optString("snToken", ""),
            ready = true,
            usesSeed = false,
            isShared = obj.optBoolean("isShared", false),
            at = at,
        )
    }

    private fun clearStoredSession() {
        fileStore.delete(SESSION_FILE)
    }

    private fun randomMac(): String =
        PortalCipher.randomHex(6).chunked(2).joinToString(":")

    companion object {
        private const val SESSION_FILE = "jixen-session.json"
        private const val SESSION_FILE_MS = 21_600_000L
        private const val SESSION_MAX_AGE_MS = 21_600_000L
        private const val SEED_RESCUE_ROUNDS = 3
        private const val GEO_BLOCKED = "portal100024"

        private const val SHARED_EMAIL = "kinoplayer@outlook.es"
        private const val SHARED_PASSWORD_SALT = "cloudstream"
        private const val SHARED_PASSWORD_RAW = "Cris2337677"

        val SESSION_DEAD = setOf(
            "aaa100027", "aaa100028", "aaa100080", "aaa100082", "aaa100083", "portal200001",
        )

        private val VERSION_BLOCK_RE = Regex("200001|版本已停止使用", RegexOption.IGNORE_CASE)
        private val AUTH_ERROR_RE = Regex("未登录|sesi[oó]n|login|token.*expir|invalid.*sn", RegexOption.IGNORE_CASE)
    }
}
