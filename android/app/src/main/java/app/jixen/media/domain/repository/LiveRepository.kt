package app.jixen.media.domain.repository

import app.jixen.media.domain.model.LiveCategory
import app.jixen.media.domain.model.LiveChannelsPage
import app.jixen.media.domain.model.LiveStreamResult
import app.jixen.media.domain.model.M3uChannel

interface LiveRepository {
    suspend fun categories(): List<LiveCategory>
    suspend fun channels(columnId: Long?, pageNum: Int, pageSize: Int): LiveChannelsPage
    suspend fun resolveLive(channelCode: String, force: Boolean = false): LiveStreamResult
    suspend fun fetchM3u(url: String): List<M3uChannel>
    fun channelName(channelCode: String): String
}
