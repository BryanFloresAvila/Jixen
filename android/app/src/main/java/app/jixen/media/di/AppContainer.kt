package app.jixen.media.di

import android.content.Context
import app.jixen.media.data.config.PortalConfigStore
import app.jixen.media.data.config.SeedStore
import app.jixen.media.data.diagnostics.ErrorRingBuffer
import app.jixen.media.data.network.DohDnsResolver
import app.jixen.media.data.network.HttpClientFactory
import app.jixen.media.data.network.NetworkDiagnosticsRunner
import app.jixen.media.data.portal.MovieZoneFallback
import app.jixen.media.data.portal.PortalApiClient
import app.jixen.media.data.portal.PortalCatalogRepository
import app.jixen.media.data.portal.SessionManager
import app.jixen.media.data.portal.TvPlusResolver
import app.jixen.media.data.storage.JsonFileStore
import app.jixen.media.server.LocalRpcServer
import app.jixen.media.server.MediaProxyServer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    private val bgScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val started = AtomicBoolean(false)

    val fileStore = JsonFileStore(File(appContext.filesDir, "jixen-data"))
    val errorRing = ErrorRingBuffer()
    val dnsResolver = DohDnsResolver()
    val httpFactory = HttpClientFactory(dnsResolver, fileStore)

    private lateinit var sessionManagerRef: SessionManager

    val configStore = PortalConfigStore(
        fileStore = fileStore,
        httpClientProvider = { httpFactory.client() },
        onProtocolChanged = {
            if (::sessionManagerRef.isInitialized) {
                sessionManagerRef.invalidate("remote-config protocol changed")
            }
        },
    )

    val seedStore = SeedStore(
        fileStore = fileStore,
        configStore = configStore,
        errorRing = errorRing,
        httpClientProvider = { httpFactory.client() },
        fallbackAssetReader = {
            try {
                appContext.assets.open("config/seeds-fallback.json")
                    .bufferedReader(Charsets.UTF_8)
                    .use { it.readText() }
            } catch (_: Throwable) {
                null
            }
        },
    )

    val apiClient = PortalApiClient(configStore, httpFactory, dnsResolver)
    val sessionManager = SessionManager(
        apiClient = apiClient,
        configStore = configStore,
        seedStore = seedStore,
        fileStore = fileStore,
        errorRing = errorRing,
        dnsResolver = dnsResolver,
    ).also { sessionManagerRef = it }

    val tvPlusResolver = TvPlusResolver(httpFactory)
    val movieZoneFallback = MovieZoneFallback(httpFactory)
    val catalogRepository = PortalCatalogRepository(
        sessionManager = sessionManager,
        configStore = configStore,
        seedStore = seedStore,
        fileStore = fileStore,
        movieZone = movieZoneFallback,
        httpFactory = httpFactory,
    )
    val diagnosticsRunner = NetworkDiagnosticsRunner(dnsResolver, httpFactory)

    val mediaProxyServer = MediaProxyServer(httpFactory, dnsResolver, errorRing)
    val localRpcServer = LocalRpcServer(
        catalogRepo = catalogRepository,
        sessionRepo = sessionManager,
        configStore = configStore,
        seedStore = seedStore,
        tvPlusResolver = tvPlusResolver,
        proxyServer = mediaProxyServer,
        httpFactory = httpFactory,
        dnsResolver = dnsResolver,
        diagnosticsRunner = diagnosticsRunner,
        errorRing = errorRing,
    )

    fun ensureStarted(): Boolean {
        if (!started.compareAndSet(false, true)) return true
        mediaProxyServer.start()
        localRpcServer.start()

        bgScope.launch {
            delay(500L)
            while (isActive) {
                try { configStore.refresh() } catch (_: Throwable) {}
                delay(PortalConfigStore.REFRESH_INTERVAL_MS)
            }
        }
        bgScope.launch {
            delay(2_000L)
            while (isActive) {
                try { seedStore.refreshSeeds() } catch (_: Throwable) {}
                delay(15 * 60_000L)
            }
        }
        return true
    }

    fun shutdown() {
        bgScope.cancel()
        localRpcServer.stop()
        mediaProxyServer.stop()
    }
}
