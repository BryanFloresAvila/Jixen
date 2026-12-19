package app.jixen.media.domain.model

data class LiveCategory(
    val id: Long,
    val name: String,
    val code: String = "",
)

data class LiveChannel(
    val channelCode: String,
    val index: Int,
    val name: String,
    val logo: String = "",
    val uhd: Boolean = false,
    val fav: Boolean = false,
    val now: String = "En vivo",
    val next: String = "",
    val time: String = "",
    val group: String = "",
    val isAddon: Boolean = false,
    val streamUrl: String = "",
)

data class LiveChannelsPage(
    val channels: List<LiveChannel>,
    val pageNum: Int,
    val hasMore: Boolean,
)

data class LiveStreamResult(
    val url: String,
    val backupUrls: List<String> = emptyList(),
    val mime: String = "application/x-mpegurl",
    val headers: Map<String, String> = emptyMap(),
    val name: String = "",
    val isHls: Boolean = true,
)

data class M3uChannel(
    val channelCode: String,
    val index: Int,
    val name: String,
    val logo: String,
    val group: String,
    val url: String,
    val isAddon: Boolean = true,
    val now: String = "En vivo",
    val fav: Boolean = false,
)
