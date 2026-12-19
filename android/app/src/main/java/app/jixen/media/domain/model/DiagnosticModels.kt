package app.jixen.media.domain.model

data class DnsResolution(
    val host: String,
    val ips: List<String>,
    val source: String,
    val at: Long,
)

data class DohProvider(
    val ip: String,
    val sni: String,
    val path: String,
)

data class TcpProbeResult(
    val ip: String,
    val port: Int,
    val ok: Boolean,
    val ms: Long,
    val error: String = "",
)

data class DnsLayerResult(
    val ok: Boolean,
    val ips: List<String> = emptyList(),
    val ms: Long = 0L,
    val source: String = "",
    val error: String = "",
)

data class HttpCheckResult(
    val host: String,
    val ip: String,
    val ok: Boolean,
    val status: Int = 0,
    val ms: Long = 0L,
    val error: String = "",
)

data class HostDiagnostic(
    val host: String,
    val system: DnsLayerResult,
    val doh: DnsLayerResult,
    val mismatch: Boolean,
    val tcp443: TcpProbeResult? = null,
    val http: HttpCheckResult? = null,
    val dialIp: String = "",
    val tried: List<TcpProbeResult> = emptyList(),
    val verdict: String = "unknown",
    val timeout: Boolean = false,
)

data class ProviderProbe(
    val ip: String,
    val sni: String,
    val reachable: Boolean,
    val ms: Long,
    val queryMs: Long = 0L,
    val error: String = "",
    val timeout: Boolean = false,
)

data class PublicIpProbe(
    val ok: Boolean,
    val ip: String = "",
    val status: Int = 0,
    val ms: Long = 0L,
    val error: String = "",
    val timeout: Boolean = false,
)

data class LayerProbe(
    val ok: Boolean,
    val status: Int = 0,
    val ms: Long = 0L,
    val error: String = "",
    val timeout: Boolean = false,
)
