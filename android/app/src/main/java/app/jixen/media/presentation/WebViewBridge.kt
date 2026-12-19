package app.jixen.media.presentation

import android.os.Build
import android.webkit.JavascriptInterface
import androidx.media3.common.util.UnstableApi
import app.jixen.media.player.ExoPlayerController
import org.json.JSONObject

class AndroidHostBridge(
    private val widthPx: () -> Int,
    private val heightPx: () -> Int,
    private val isTv: () -> Boolean,
    private val ensureServiceStarted: () -> Boolean,
    private val onExit: () -> Unit,
    private val onTextInputChanged: (Boolean) -> Unit,
) {
    @JavascriptInterface
    fun getDeviceInfoJson(): String = JSONObject()
        .put("modelName", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
        .put("platformVersion", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
        .put("screenWidth", widthPx())
        .put("screenHeight", heightPx())
        .put("isTv", isTv())
        .toString()

    @JavascriptInterface
    fun ensureService(): Boolean = ensureServiceStarted()

    @JavascriptInterface
    fun exitApp() = onExit()

    @JavascriptInterface
    fun setTextInputActive(active: Boolean) = onTextInputChanged(active)
}

@UnstableApi
class AndroidPlayerBridge(
    private val controller: ExoPlayerController,
) {
    @JavascriptInterface
    fun play(url: String, mode: String, startSec: Int) = controller.play(url, mode, startSec)

    @JavascriptInterface
    fun pause() = controller.pause()

    @JavascriptInterface
    fun resume() = controller.resume()

    @JavascriptInterface
    fun togglePause() = controller.togglePause()

    @JavascriptInterface
    fun seekTo(sec: Int) = controller.seekTo(sec)

    @JavascriptInterface
    fun setAspect(mode: String) = controller.setAspect(mode)

    @JavascriptInterface
    fun stop() = controller.stop()

    @JavascriptInterface
    fun getState(): String = controller.getState()
}
