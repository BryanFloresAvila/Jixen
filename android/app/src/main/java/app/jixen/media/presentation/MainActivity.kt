package app.jixen.media.presentation

import android.annotation.SuppressLint
import android.app.UiModeManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.PlayerView
import app.jixen.media.BuildConfig
import app.jixen.media.JixenApplication
import app.jixen.media.player.ExoPlayerController
import org.json.JSONObject

@UnstableApi
class MainActivity : AppCompatActivity() {

    private lateinit var playerView: PlayerView
    private lateinit var webView: WebView
    private lateinit var exoController: ExoPlayerController
    private var assetPort: Int = 18551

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
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }

        playerView = PlayerView(this).apply {
            visibility = View.GONE
            useController = false
            setShutterBackgroundColor(Color.BLACK)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
                Gravity.CENTER,
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            overScrollMode = View.OVER_SCROLL_NEVER
            isFocusable = true
            isFocusableInTouchMode = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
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
            runOnUiThread { webView.evaluateJavascript(script, null) }
        }

        val container = (application as JixenApplication).container
        container.ensureStarted()
        assetPort = container.assetServer.port.takeIf { it > 0 } ?: 18551

        configureWebView(webView, container)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                dispatchJsKey(461, "Back")
            }
        })

        webView.loadUrl("http://127.0.0.1:$assetPort/index.html")
        webView.requestFocus()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(wv: WebView, container: app.jixen.media.di.AppContainer) {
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

        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?,
            ): WebResourceResponse? {
                val uri = request?.url ?: return null
                if (uri.scheme == "http" && uri.host == "127.0.0.1" && uri.port == assetPort) {
                    return container.assetServer.intercept(uri.encodedPath ?: "/index.html")
                }
                return super.shouldInterceptRequest(view, request)
            }
        }
        wv.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                Log.d(TAG, "[JS:${msg.messageLevel()}] ${msg.message()}")
                return true
            }
        }

        wv.addJavascriptInterface(
            AndroidHostBridge(
                widthPx = { resources.displayMetrics.widthPixels },
                heightPx = { resources.displayMetrics.heightPixels },
                isTv = ::isTelevisionDevice,
                ensureServiceStarted = { container.ensureStarted() },
                onExit = { runOnUiThread { finishAffinity() } },
                onTextInputChanged = { textInputActive = it },
            ),
            "JixenAndroid",
        )
        wv.addJavascriptInterface(AndroidPlayerBridge(exoController), "JixenAndroidPlayer")
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            RemoteKeyMapper.map(event.keyCode)?.let { mapped ->
                val isTextBypass = textInputActive &&
                    event.keyCode != KeyEvent.KEYCODE_BACK &&
                    event.keyCode != KeyEvent.KEYCODE_ESCAPE
                if (!isTextBypass) {
                    dispatchJsKey(mapped.code, mapped.key)
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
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
        runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    private fun isTelevisionDevice(): Boolean {
        val uiModeManager = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        if (uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) return true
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
        try { webView.destroy() } catch (_: Throwable) {}
        super.onDestroy()
    }

    companion object {
        private const val TAG = "JixenMain"
    }
}
