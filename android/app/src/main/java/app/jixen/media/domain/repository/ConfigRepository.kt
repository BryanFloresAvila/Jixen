package app.jixen.media.domain.repository

import app.jixen.media.domain.model.RemoteConfig
import app.jixen.media.domain.model.RemoteConfigStatus

interface ConfigRepository {
    fun getCurrent(): RemoteConfig?
    fun status(): RemoteConfigStatus
    suspend fun refresh(): Result<RemoteConfig>
}
