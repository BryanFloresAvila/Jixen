package app.jixen.media.domain.model

data class PortalSession(
    val sn: String = "",
    val userId: String = "",
    val userToken: String = "",
    val snToken: String = "",
    val jwtToken: String = "",
    val ready: Boolean = false,
    val seed: SeedCredential? = null,
    val usesSeed: Boolean = false,
    val isShared: Boolean = false,
    val at: Long = 0L,
    val lastError: String = "",
)

data class SeedCredential(
    val userId: String,
    val userToken: String,
    val sn: String = "",
    val customer: String = "",
    val jwtToken: String = "",
    val exp: Long = 0L,
) {
    fun identity(): String = "${sn.trim()}|${userToken.trim().takeLast(6)}"
}

data class RemoteConfig(
    val version: String = "",
    val upstreamVersion: String = "",
    val apkVersion: String = "",
    val apkVerHeader: String = "",
    val updatedAt: String = "",
    val keyHex: String = "",
    val hosts: List<String> = emptyList(),
    val portalCode: String = "",
    val appId: String = "",
    val spkgVer: String = "",
    val clientMetaSalt: String = "",
    val sntokenSalt: String = "",
    val uaCdn: String = "",
    val kinoSeedUrl: String = "",
    val kinoBearer: String = "",
    val seedUrls: List<String> = emptyList(),
    val rootCodes: Map<String, String> = emptyMap(),
)

data class RemoteConfigStatus(
    val loaded: Boolean,
    val source: String,
    val updatedAt: String,
    val version: String,
    val apkVersion: String,
    val hostsCount: Int,
    val seedUrlsCount: Int,
    val lastError: String,
)

data class UpstreamProxyConfig(
    val host: String,
    val port: Int,
    val auth: String = "",
    val secure: Boolean = false,
)

data class ErrorEntry(
    val at: Long,
    val src: String,
    val msg: String,
)

class PortalApiException(
    val portalCode: String,
    override val message: String,
) : Exception(message)
