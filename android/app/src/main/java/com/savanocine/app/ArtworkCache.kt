package com.savanocine.app

import android.content.Context
import java.io.File
import java.security.MessageDigest

/**
 * Disk-backed artwork cache for the local ("sem PC") server.
 *
 * Posters used to live only in a 64 MB in-memory LRU, so every app restart re-downloaded the same
 * covers over mobile data. Entries now persist in `cacheDir/artwork-cache`, expire after [ttlMs]
 * and are evicted least-recently-used once the folder grows past [maxBytes].
 */
class ArtworkCache(
    context: Context,
    private val maxBytes: Long = DEFAULT_MAX_BYTES,
    private val ttlMs: Long = DEFAULT_TTL_MS,
) {
    private val dir = File(context.cacheDir, "artwork-cache").apply { runCatching { mkdirs() } }

    /** Returns a fresh cached file for [url], refreshing its recency, or null on miss/expiry. */
    fun read(url: String, now: Long = System.currentTimeMillis()): File? {
        val key = keyFor(url)
        for (extension in ALLOWED_EXTENSIONS) {
            val file = File(dir, "$key$extension")
            if (!file.isFile) continue
            if (now - file.lastModified() > ttlMs) {
                runCatching { file.delete() }
                return null
            }
            runCatching { file.setLastModified(now) }
            return file
        }
        return null
    }

    /** Persists [bytes] for [url] (extension derived from [mime]) and prunes the folder. */
    fun write(url: String, bytes: ByteArray, mime: String): File? {
        val key = keyFor(url)
        val file = File(dir, "$key${extensionFor(mime)}")
        return try {
            val tmp = File(dir, "${file.name}.tmp")
            tmp.writeBytes(bytes)
            if (file.exists()) runCatching { file.delete() }
            if (!tmp.renameTo(file)) {
                tmp.copyTo(file, overwrite = true)
                runCatching { tmp.delete() }
            }
            prune()
            file
        } catch (_: Exception) {
            null
        }
    }

    /** Deletes entries older than the TTL and then LRU entries until the folder fits [maxBytes]. */
    fun prune(now: Long = System.currentTimeMillis()) {
        val files = runCatching { dir.listFiles()?.filter { it.isFile } ?: emptyList() }.getOrDefault(emptyList())
        var total = 0L
        val alive = ArrayList<File>(files.size)
        for (file in files) {
            if (file.name.endsWith(".tmp") || now - file.lastModified() > ttlMs) {
                total += 0L
                runCatching { file.delete() }
                continue
            }
            total += file.length()
            alive += file
        }
        if (total <= maxBytes) return
        alive.sortBy { it.lastModified() }
        for (file in alive) {
            if (total <= maxBytes) break
            val size = file.length()
            if (runCatching { file.delete() }.getOrDefault(false)) total -= size
        }
    }

    private fun keyFor(url: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }.take(32)
    }

    companion object {
        const val DEFAULT_TTL_MS = 30L * 24 * 60 * 60 * 1000
        const val DEFAULT_MAX_BYTES = 128L * 1024 * 1024
        private val ALLOWED_EXTENSIONS = listOf(".jpg", ".png", ".webp", ".gif", ".avif")

        fun extensionFor(mime: String): String = when (mime.lowercase()) {
            "image/png" -> ".png"
            "image/webp" -> ".webp"
            "image/gif" -> ".gif"
            "image/avif" -> ".avif"
            else -> ".jpg"
        }

        fun mimeFor(file: File): String = when (file.extension.lowercase()) {
            "png" -> "image/png"
            "webp" -> "image/webp"
            "gif" -> "image/gif"
            "avif" -> "image/avif"
            else -> "image/jpeg"
        }
    }
}
