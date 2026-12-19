package app.jixen.media.domain.model

data class CatalogItem(
    val id: String,
    val title: String,
    val name: String = title,
    val category: String = "",
    val kind: String = "película",
    val score: String = "—",
    val year: String = "—",
    val duration: String = "",
    val genres: List<String> = emptyList(),
    val director: String = "",
    val actors: String = "",
    val synopsis: String = "",
    val poster: String = "",
    val landscape: String = "",
    val backdrop: String = "",
    val type: String = "movie",
    val alias: String = "",
    val country: String = "",
    val releaseDate: String = "",
    val tagline: String = "",
    val volumeCount: Int = 0,
    val updateCount: Int = 0,
    val moreAudio: Int = 0,
    val moreSubtitle: Int = 0,
    val row: String = "",
    val streamUrl: String = "",
    val portal: Boolean = true,
    val source: String = "",
    val cachedAt: Long = 0L,
)

data class Episode(
    val id: String,
    val title: String,
    val name: String = title,
    val number: Int,
    val duration: String = "",
    val quality: String = "",
    val picture: String = "",
    val description: String = "",
    val seriesId: String = "",
)

data class Season(
    val id: String,
    val number: Int,
)

data class HomeResult(
    val root: String,
    val pageNum: Int,
    val items: List<CatalogItem>,
    val cached: Boolean = false,
    val stale: Boolean = false,
)

data class SearchResult(
    val items: List<CatalogItem>,
    val total: Int = items.size,
    val cached: Boolean = false,
)

data class DetailResult(
    val item: CatalogItem,
    val episodes: List<Episode>,
    val seasons: List<Season>,
    val seasonNumbers: List<Int> = emptyList(),
)

data class MediaTrack(
    val codec: String,
    val format: String,
    val quality: String,
    val height: Int,
    val bitrateKbps: Double,
    val frameRate: Double,
    val index: Int = 0,
    val audio: String = "",
)

data class SubtitleTrack(
    val lang: String,
    val url: String,
    val format: String = "srt",
)

data class MediaInfoResult(
    val name: String,
    val audio: String,
    val subtitles: List<SubtitleTrack>,
    val tracks: List<MediaTrack>,
    val selected: MediaTrack,
    val duration: Double,
)

data class BackupSource(
    val url: String,
    val headers: Map<String, String> = emptyMap(),
)

data class ResolveOptions(
    val trackIndex: Int? = null,
    val quality: String = "auto",
    val hevc: Boolean = true,
    val uhd: Boolean = false,
    val title: String = "",
    val episodeNumber: Int = 0,
)

data class ResolvedStream(
    val url: String,
    val mime: String,
    val codec: String = "",
    val quality: String = "",
    val duration: Double = 0.0,
    val selectedTrack: MediaTrack? = null,
    val availableTracks: List<MediaTrack> = emptyList(),
    val trackIndex: Int = 0,
    val audio: String = "",
    val headers: Map<String, String> = emptyMap(),
    val backupUrls: List<BackupSource> = emptyList(),
    val subtitles: List<SubtitleTrack> = emptyList(),
    val name: String = "",
    val isHls: Boolean = false,
    val source: String = "",
)
