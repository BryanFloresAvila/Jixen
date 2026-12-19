package app.jixen.media.domain.repository

import app.jixen.media.domain.model.DetailResult
import app.jixen.media.domain.model.HomeResult
import app.jixen.media.domain.model.MediaInfoResult
import app.jixen.media.domain.model.ResolveOptions
import app.jixen.media.domain.model.ResolvedStream
import app.jixen.media.domain.model.SearchResult

interface CatalogRepository {
    suspend fun home(root: String, pageNum: Int): HomeResult
    suspend fun search(query: String, pageNum: Int): SearchResult
    suspend fun detail(contentId: String): DetailResult
    suspend fun mediaInfo(contentId: String, seriesContentId: String?): MediaInfoResult
    suspend fun resolveVod(
        contentId: String,
        seriesContentId: String?,
        options: ResolveOptions,
    ): ResolvedStream
}
