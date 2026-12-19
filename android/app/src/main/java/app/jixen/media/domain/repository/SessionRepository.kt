package app.jixen.media.domain.repository

import app.jixen.media.domain.model.PortalSession
import app.jixen.media.domain.model.SeedCredential

interface SessionRepository {
    fun current(): PortalSession
    suspend fun ensureSession(force: Boolean = false): PortalSession
    fun setManualSession(userId: String, userToken: String, sn: String = ""): Boolean
    suspend fun loginSharedAccount(): PortalSession
    suspend fun resetIdentity(): PortalSession
    fun resetAfterLiveFailure()
    fun adoptSeed(seed: SeedCredential)
    fun invalidate(reason: String = "")
}
