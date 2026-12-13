package com.savanocine.app

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Thin Kotlin facade over the optional Go torrent engine (gomobile AAR).
 *
 * All BitTorrent work happens in `android/torrent-engine` (Go); this class only forwards
 * calls and normalizes JSON so the local HTTP API can expose the same contract as the PC server.
 */
object TorrentBridge {

    private var started = false
    private var enginePort = 0

    private val engineClass: Class<*>? by lazy {
        runCatching { Class.forName("com.savanocine.torrent.engine.Engine") }.getOrNull()
    }

    /** True when the optional gomobile AAR is packaged in this build. */
    val isAvailable: Boolean get() = engineClass != null

    /** Starts the engine (idempotent). Cache lives in the app's private storage. */
    @Synchronized
    fun start(context: Context, maxCacheBytes: Long = DEFAULT_CACHE_BYTES): Boolean {
        if (started) return true
        if (!isAvailable) return false
        return try {
            val cls = engineClass ?: return false
            val cacheDir = File(context.filesDir, "torrent-cache").apply { mkdirs() }.absolutePath
            cls.getMethod("start", String::class.java, Long::class.javaPrimitiveType, Long::class.javaPrimitiveType)
                .invoke(null, cacheDir, 0L, maxCacheBytes)
            enginePort = (cls.getMethod("port").invoke(null) as? Long)?.toInt() ?: 0
            started = enginePort > 0
            started
        } catch (error: Throwable) {
            android.util.Log.e("SavanoTorrent", "start failed", error)
            false
        }
    }

    @Synchronized
    fun stop() {
        if (!started) return
        runCatching { engineClass?.getMethod("stop")?.invoke(null) }
        started = false
        enginePort = 0
    }

    val port: Int get() = enginePort

    private fun callString(method: String, vararg args: Any?): String? = runCatching {
        val cls = engineClass ?: return null
        val types = args.map { arg ->
            when (arg) {
                is String -> String::class.java
                is Long -> Long::class.javaPrimitiveType
                is Int -> Long::class.javaPrimitiveType
                else -> Any::class.java
            }
        }.toTypedArray()
        cls.getMethod(method, *types).invoke(null, *args.map { if (it is Int) it.toLong() else it }.toTypedArray()) as? String
    }.getOrNull()

    /** Adds a torrent by info hash or magnet and returns its key. */
    fun add(identifier: String): String? = callString("add", identifier)

    fun status(key: String): JSONObject? = callString("status", key)?.let { JSONObject(it) }

    fun streamUrl(key: String, fileIdx: Int): String? = callString("streamURL", key, fileIdx)

    fun files(key: String): JSONObject? = callString("filesJSON", key)?.let { JSONObject(it) }

    /** Key normalization: the Go engine keys torrents by info hash (hex/base32). */
    fun keyFor(infoHash: String): String = infoHash.trim().lowercase()

    private const val DEFAULT_CACHE_BYTES = 3L * 1024 * 1024 * 1024
}
