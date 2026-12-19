package app.jixen.media

import android.app.Application
import app.jixen.media.di.AppContainer

class JixenApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        container.ensureStarted()
    }

    override fun onTerminate() {
        if (::container.isInitialized) {
            container.shutdown()
        }
        super.onTerminate()
    }
}
