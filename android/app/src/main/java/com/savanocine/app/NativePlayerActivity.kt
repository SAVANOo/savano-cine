package com.savanocine.app

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.WindowManager
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Native playback (Fase 4) with Media3/ExoPlayer: hardware decoding for MKV/HEVC/AC3/EAC3,
 * which the WebView cannot guarantee. Launched from the web player through the
 * `SavanoNative.openNativePlayer(...)` JS bridge.
 */
class NativePlayerActivity : AppCompatActivity() {

    private var player: ExoPlayer? = null
    private lateinit var playerView: PlayerView
    private lateinit var statusView: TextView
    private val io = Executors.newSingleThreadExecutor()

    private var mediaKey: String = ""
    private var title: String = ""
    private var durationMs: Long = 0
    private var lastSavedMs: Long = 0
    private var progressHandler: android.os.Handler? = null
    private var progressTick: Runnable? = null

    @SuppressLint("SetTextI18n")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_native_player)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        playerView = findViewById(R.id.playerView)
        statusView = findViewById(R.id.playerStatus)

        val streamUrl = intent.getStringExtra(EXTRA_URL).orEmpty()
        title = intent.getStringExtra(EXTRA_TITLE).orEmpty().ifBlank { "Savano Cine" }
        val startSec = intent.getDoubleExtra(EXTRA_START_SEC, 0.0)
        val subtitleUrl = intent.getStringExtra(EXTRA_SUBTITLE_URL).orEmpty()
        mediaKey = intent.getStringExtra(EXTRA_MEDIA_KEY).orEmpty().ifBlank { streamUrl.take(240) }

        if (streamUrl.isBlank()) {
            finish()
            return
        }

        val exoPlayer = ExoPlayer.Builder(this).build()
        player = exoPlayer
        playerView.player = exoPlayer
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)

        val builder = MediaItem.Builder()
            .setUri(streamUrl)
            .setMediaMetadata(
                androidx.media3.common.MediaMetadata.Builder()
                    .setTitle(title)
                    .build()
            )

        // Sidecar/embedded subtitles resolved by the local server (WebVTT).
        val subtitleMime = resolveSubtitle(subtitleUrl)
        if (subtitleMime != null) {
            builder.setSubtitleConfigurations(
                listOf(
                    MediaItem.SubtitleConfiguration.Builder(android.net.Uri.parse(subtitleMime))
                        .setMimeType(MimeTypes.TEXT_VTT)
                        .setLanguage("pt")
                        .setSelectionFlags(androidx.media3.common.C.SELECTION_FLAG_DEFAULT)
                        .build()
                )
            )
        }

        exoPlayer.setMediaItem(builder.build())
        if (startSec > 1) exoPlayer.seekTo((startSec * 1000).toLong())
        exoPlayer.prepare()
        exoPlayer.playWhenReady = true

        exoPlayer.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) {
                    statusView.visibility = TextView.GONE
                    durationMs = exoPlayer.duration.coerceAtLeast(0)
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                statusView.visibility = TextView.VISIBLE
                statusView.text = "Não foi possível reproduzir aqui (${error.errorCodeName}). Use o player da interface."
            }
        })

        schemaTick()
    }

    /**
     * Accepts either a WebVTT URL (sidecar) or a `/tracks` JSON endpoint and returns the
     * WebVTT URL to attach (or null).
     */
    private fun resolveSubtitle(subtitleUrl: String): String? {
        if (subtitleUrl.isBlank()) return null
        val absoluteInput = if (subtitleUrl.startsWith("/")) {
            "http://127.0.0.1:${LocalServer.DEFAULT_PORT}$subtitleUrl"
        } else {
            subtitleUrl
        }
        if (absoluteInput.endsWith(".vtt", true) || absoluteInput.contains("/subtitle?")) {
            return absoluteInput
        }
        return try {
            val connection = (URL(absoluteInput).openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 6000
            }
            if (connection.responseCode !in 200..299) {
                connection.disconnect()
                return null
            }
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            connection.disconnect()
            val tracks = JSONArray(text)
            var chosen: JSONObject? = null
            for (index in 0 until tracks.length()) {
                val track = tracks.optJSONObject(index) ?: continue
                if (chosen == null) chosen = track
                if (Regex("(pt|por|pob|portugu)", RegexOption.IGNORE_CASE).containsMatchIn(track.optString("label"))) {
                    chosen = track
                    break
                }
            }
            chosen?.optString("url")?.let { relative ->
                if (relative.startsWith("http")) relative else "http://127.0.0.1:${LocalServer.DEFAULT_PORT}$relative"
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun schemaTick() {
        val handler = android.os.Handler(mainLooper)
        val tick = object : Runnable {
            override fun run() {
                saveProgress()
                handler.postDelayed(this, 15_000)
            }
        }
        progressHandler = handler
        progressTick = tick
        handler.postDelayed(tick, 15_000)
    }

    private fun saveProgress() {
        val exo = player ?: return
        val positionMs = exo.currentPosition
        if (positionMs < 5_000 || kotlin.math.abs(positionMs - lastSavedMs) < 5_000) return
        lastSavedMs = positionMs
        val payload = JSONObject()
            .put("profileId", intent.getStringExtra(EXTRA_PROFILE_ID) ?: LocalStore.DEFAULT_PROFILE_ID)
            .put("mediaKey", mediaKey)
            .put("title", title)
            .put("positionSec", positionMs / 1000.0)
            .put("durationSec", (durationMs.takeIf { it > 0 } ?: positionMs) / 1000.0)
        io.execute {
            runCatching {
                val connection = (
                    URL("http://127.0.0.1:${LocalServer.DEFAULT_PORT}/api/addons/progress").openConnection()
                        as HttpURLConnection
                    ).apply {
                    requestMethod = "POST"
                    connectTimeout = 4000
                    readTimeout = 4000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                }
                connection.outputStream.use { it.write(payload.toString().toByteArray()) }
                connection.responseCode
                connection.disconnect()
            }
        }
    }

    override fun onPause() {
        super.onPause()
        saveProgress()
        player?.pause()
    }

    override fun onDestroy() {
        progressTick?.let { progressHandler?.removeCallbacks(it) }
        saveProgress()
        player?.release()
        player = null
        io.shutdownNow()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_URL = "stream_url"
        const val EXTRA_TITLE = "stream_title"
        const val EXTRA_START_SEC = "start_sec"
        const val EXTRA_SUBTITLE_URL = "subtitle_url"
        const val EXTRA_MEDIA_KEY = "media_key"
        const val EXTRA_PROFILE_ID = "profile_id"
    }
}
