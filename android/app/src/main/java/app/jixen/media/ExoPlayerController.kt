package app.jixen.media

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.WindowManager
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import java.util.Locale

@UnstableApi
class ExoPlayerController(
    private val activity: Activity,
    private val playerView: PlayerView,
    private val onEvent: (type: String, arg1: String, arg2: String) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null
    private var active = false
    private var pausedBeforeBackground = false

    private val ticker = object : Runnable {
        override fun run() {
            val p = player ?: return
            if (!active) return
            try {
                val posSec = (p.currentPosition.coerceAtLeast(0L)) / 1000.0
                val rawDur = p.duration
                val durSec = if (rawDur != C.TIME_UNSET && rawDur > 0L) rawDur / 1000.0 else 0.0
                onEvent("timeupdate", posSec.toString(), durSec.toString())
            } catch (_: Throwable) {
            }
            mainHandler.postDelayed(this, 300L)
        }
    }

    private val listener = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            val p = player ?: return
            when (playbackState) {
                Player.STATE_BUFFERING -> {
                    if (active) onEvent("buffering", "true", "")
                }

                Player.STATE_READY -> {
                    if (!active) return
                    onEvent("buffering", "false", "")
                    val rawDur = p.duration
                    val durSec = if (rawDur != C.TIME_UNSET && rawDur > 0L) rawDur / 1000.0 else 0.0
                    if (p.playWhenReady) {
                        onEvent("playing", durSec.toString(), "")
                        startTicker()
                    }
                }

                Player.STATE_ENDED -> {
                    stopTicker()
                    if (active) onEvent("ended", "", "")
                }

                Player.STATE_IDLE -> {
                    stopTicker()
                }
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            val codeName = error.errorCodeName
            Log.w(TAG, "ExoPlayer error: $codeName (${error.message})")
            stopTicker()
            if (active) {
                active = false
                setScreenOn(false)
                playerView.visibility = View.GONE
                onEvent("error", codeName, error.message ?: "")
            }
        }
    }

    private fun ensurePlayer(): ExoPlayer {
        player?.let { return it }

        val httpFactory = DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(20_000)
            .setUserAgent("Jixen-Android/1.0")

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(6_000, 20_000, 1_500, 3_000)
            .build()

        val audioAttrs = AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
            .setUsage(C.USAGE_MEDIA)
            .build()

        val exo = ExoPlayer.Builder(activity)
            .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
            .setLoadControl(loadControl)
            .setAudioAttributes(audioAttrs, true)
            .build()

        exo.addListener(listener)
        playerView.player = exo
        playerView.useController = false
        playerView.keepScreenOn = true
        player = exo
        return exo
    }

    fun play(url: String, mode: String, startSec: Int) {
        mainHandler.post {
            if (url.isBlank()) {
                onEvent("error", "EMPTY_URL", "")
                return@post
            }
            try {
                val exo = ensurePlayer()
                active = true
                pausedBeforeBackground = false
                playerView.visibility = View.VISIBLE
                setScreenOn(true)

                val itemBuilder = MediaItem.Builder().setUri(url)
                val lower = url.lowercase(Locale.ROOT)
                if (lower.contains(".m3u8") || lower.contains("/stream.m3u8")) {
                    itemBuilder.setMimeType(MimeTypes.APPLICATION_M3U8)
                }

                exo.setMediaItem(itemBuilder.build())
                exo.prepare()
                if (mode != "live" && startSec > 3) {
                    exo.seekTo(startSec * 1000L)
                }
                exo.playWhenReady = true
                onEvent("buffering", "true", "")
            } catch (t: Throwable) {
                Log.e(TAG, "Failed to start playback", t)
                active = false
                setScreenOn(false)
                playerView.visibility = View.GONE
                onEvent("error", t.javaClass.simpleName, t.message ?: "")
            }
        }
    }

    fun pause() {
        mainHandler.post {
            player?.playWhenReady = false
            stopTicker()
        }
    }

    fun resume() {
        mainHandler.post {
            val p = player ?: return@post
            if (!active) return@post
            p.playWhenReady = true
            startTicker()
        }
    }

    fun togglePause() {
        mainHandler.post {
            val p = player ?: return@post
            if (!active) return@post
            if (p.playWhenReady) {
                p.playWhenReady = false
                stopTicker()
            } else {
                p.playWhenReady = true
                startTicker()
            }
        }
    }

    fun seekTo(sec: Int) {
        mainHandler.post {
            val p = player ?: return@post
            if (!active) return@post
            val targetMs = (sec.coerceAtLeast(0)) * 1000L
            p.seekTo(targetMs)
        }
    }

    fun setAspect(mode: String) {
        mainHandler.post {
            val resizeMode = when (mode.lowercase(Locale.ROOT)) {
                "full", "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                "16:9", "16-9" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                "4:3", "4-3", "normal", "contain" -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
            }
            playerView.resizeMode = resizeMode
        }
    }

    fun stop() {
        mainHandler.post {
            stopInternal()
        }
    }

    fun getState(): String {
        val p = player ?: return "NONE"
        return when (p.playbackState) {
            Player.STATE_IDLE -> "IDLE"
            Player.STATE_BUFFERING -> "READY"
            Player.STATE_READY -> if (p.playWhenReady) "PLAYING" else "PAUSED"
            Player.STATE_ENDED -> "IDLE"
            else -> "NONE"
        }
    }

    fun onActivityPause() {
        mainHandler.post {
            val p = player ?: return@post
            if (active && p.playWhenReady) {
                pausedBeforeBackground = true
                p.playWhenReady = false
                stopTicker()
            }
        }
    }

    fun onActivityResume() {
        mainHandler.post {
            val p = player ?: return@post
            if (active && pausedBeforeBackground) {
                pausedBeforeBackground = false
                p.playWhenReady = true
                startTicker()
            }
        }
    }

    fun release() {
        mainHandler.post {
            stopInternal()
            player?.removeListener(listener)
            player?.release()
            player = null
            playerView.player = null
        }
    }

    private fun stopInternal() {
        active = false
        pausedBeforeBackground = false
        stopTicker()
        setScreenOn(false)
        try {
            player?.stop()
            player?.clearMediaItems()
        } catch (_: Throwable) {
        }
        playerView.visibility = View.GONE
    }

    private fun startTicker() {
        mainHandler.removeCallbacks(ticker)
        mainHandler.postDelayed(ticker, 300L)
    }

    private fun stopTicker() {
        mainHandler.removeCallbacks(ticker)
    }

    private fun setScreenOn(on: Boolean) {
        if (on) {
            activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    companion object {
        private const val TAG = "JixenExoPlayer"
    }
}
