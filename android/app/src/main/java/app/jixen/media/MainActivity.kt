package app.jixen.media

import android.annotation.SuppressLint
import android.app.UiModeManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.util.Log
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import org.json.JSONObject

@UnstableApi
class MainActivity : AppCompatActivity() {

    private lateinit var playerView: PlayerView
    private lateinit var webView: WebView
    private lateinit var exoController: ExoPlayerController
    private var assetServer: LocalAssetServer? = null

    @Volatile
    private var textInputActive: Boolean = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemBars()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#08090C"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        playerView = PlayerView(this).apply {
            visibility = View.GONE
            useController = false
            setShutterBackgroundColor(Color.BLACK)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
                Gravity.CENTER
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            overScrollMode = View.OVER_SCROLL_NEVER
            isFocusable = true
            isFocusableInTouchMode = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        root.addView(playerView)
        root.addView(webView)
        setContentView(root)

        exoController = ExoPlayerController(this, playerView) { type, arg1, arg2 ->
            val jsType = JSONObject.quote(type)
            val jsArg1 = if (type == "buffering") {
                if (arg1 == "true") "true" else "false"
            } else {
                JSONObject.quote(arg1)
            }
            val jsArg2 = JSONObject.quote(arg2)
            val script = "window.__jixenAndroidPlayerEvent && window.__jixenAndroidPlayerEvent($jsType, $jsArg1, $jsArg2);"
            runOnUiThread {
                webView.evaluateJavascript(script, null)
            }
        }

        configureWebView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                dispatchJsKey(461, "Back")
            }
        })

        // Start embedded Node.js service & local HTTP asset server.
        NodeRuntime.ensureStarted(applicationContext)
        val server = LocalAssetServer(assets, assetRoot = "web", preferredPort = 18551)
        val port = server.start()
        assetServer = server

        webView.loadUrl("http://127.0.0.1:$port/index.html")
        webView.requestFocus()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(wv: WebView) {
        val settings = wv.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.userAgentString = "${settings.userAgentString} JixenAndroid/${BuildConfig.VERSION_NAME}"

        wv.webViewClient = object : WebViewClient() {}
        wv.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                Log.d(TAG, "[JS:${consoleMessage.messageLevel()}] ${consoleMessage.message()}")
                return true
            }
        }

        wv.addJavascriptInterface(AndroidHostBridge(), "JixenAndroid")
        wv.addJavascriptInterface(AndroidPlayerBridge(), "JixenAndroidPlayer")
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            val mapped = mapAndroidKey(event.keyCode)
            if (mapped != null) {
                val (jsCode, jsKey) = mapped
                val isTextBypass = textInputActive &&
                    event.keyCode != KeyEvent.KEYCODE_BACK &&
                    event.keyCode != KeyEvent.KEYCODE_ESCAPE
                if (!isTextBypass) {
                    dispatchJsKey(jsCode, jsKey)
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun mapAndroidKey(keyCode: Int): Pair<Int, String>? {
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK,
            KeyEvent.KEYCODE_ESCAPE -> 461 to "Back"

            KeyEvent.KEYCODE_DPAD_UP -> 38 to "ArrowUp"
            KeyEvent.KEYCODE_DPAD_DOWN -> 40 to "ArrowDown"
            KeyEvent.KEYCODE_DPAD_LEFT -> 37 to "ArrowLeft"
            KeyEvent.KEYCODE_DPAD_RIGHT -> 39 to "ArrowRight"
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_NUMPAD_ENTER -> 13 to "Enter"

            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> 10252 to "MediaPlayPause"
            KeyEvent.KEYCODE_MEDIA_PLAY -> 415 to "MediaPlay"
            KeyEvent.KEYCODE_MEDIA_PAUSE -> 19 to "MediaPause"
            KeyEvent.KEYCODE_MEDIA_STOP -> 413 to "MediaStop"
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> 417 to "MediaFastForward"
            KeyEvent.KEYCODE_MEDIA_REWIND -> 412 to "MediaRewind"

            KeyEvent.KEYCODE_CHANNEL_UP -> 427 to "ChannelUp"
            KeyEvent.KEYCODE_CHANNEL_DOWN -> 428 to "ChannelDown"

            KeyEvent.KEYCODE_0 -> 48 to "0"
            KeyEvent.KEYCODE_1 -> 49 to "1"
            KeyEvent.KEYCODE_2 -> 50 to "2"
            KeyEvent.KEYCODE_3 -> 51 to "3"
            KeyEvent.KEYCODE_4 -> 52 to "4"
            KeyEvent.KEYCODE_5 -> 53 to "5"
            KeyEvent.KEYCODE_6 -> 54 to "6"
            KeyEvent.KEYCODE_7 -> 55 to "7"
            KeyEvent.KEYCODE_8 -> 56 to "8"
            KeyEvent.KEYCODE_9 -> 57 to "9"

            else -> null
        }
    }

    private fun dispatchJsKey(code: Int, key: String) {
        val qKey = JSONObject.quote(key)
        val js = """
            (function() {
              try {
                var ev = new KeyboardEvent('keydown', { key: $qKey, bubbles: true, cancelable: true });
                try { Object.defineProperty(ev, 'keyCode', { get: function() { return $code; } }); } catch (e) {}
                try { Object.defineProperty(ev, 'which', { get: function() { return $code; } }); } catch (e) {}
                (document.activeElement || window).dispatchEvent(ev);
              } catch (e) {}
            })();
        """.trimIndent()
        runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    private fun isTelevisionDevice(): Boolean {
        val uiModeManager = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        if (uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) {
            return true
        }
        return packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
    }

    private fun hideSystemBars() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onPause() {
        super.onPause()
        exoController.onActivityPause()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        webView.onResume()
        exoController.onActivityResume()
    }

    override fun onDestroy() {
        exoController.release()
        assetServer?.stop()
        assetServer = null
        try {
            webView.destroy()
        } catch (_: Throwable) {
        }
        super.onDestroy()
    }

    inner class AndroidHostBridge {
        @JavascriptInterface
        fun getDeviceInfoJson(): String {
            val dm = resources.displayMetrics
            val json = JSONObject()
            json.put("modelName", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            json.put("platformVersion", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            json.put("screenWidth", dm.widthPixels)
            json.put("screenHeight", dm.heightPixels)
            json.put("isTv", isTelevisionDevice())
            return json.toString()
        }

        @JavascriptInterface
        fun ensureService(): Boolean {
            return NodeRuntime.ensureStarted(applicationContext)
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread { finishAffinity() }
        }

        @JavascriptInterface
        fun setTextInputActive(active: Boolean) {
            textInputActive = active
        }
    }

    inner class AndroidPlayerBridge {
        @JavascriptInterface
        fun play(url: String, mode: String, startSec: Int) {
            exoController.play(url, mode, startSec)
        }

        @JavascriptInterface
        fun pause() {
            exoController.pause()
        }

        @JavascriptInterface
        fun resume() {
            exoController.resume()
        }

        @JavascriptInterface
        fun togglePause() {
            exoController.togglePause()
        }

        @JavascriptInterface
        fun seekTo(sec: Int) {
            exoController.seekTo(sec)
        }

        @JavascriptInterface
        fun setAspect(mode: String) {
            exoController.setAspect(mode)
        }

        @JavascriptInterface
        fun stop() {
            exoController.stop()
        }

        @JavascriptInterface
        fun getState(): String {
            return exoController.getState()
        }
    }

    companion object {
        private const val TAG = "JixenMain"
    }
}
