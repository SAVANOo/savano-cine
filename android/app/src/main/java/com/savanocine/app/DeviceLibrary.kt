package com.savanocine.app

import android.content.ContentUris
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONObject

/**
 * Device video library (Fase 3a) backed by MediaStore — no PC and no per-folder permission.
 *
 * Videos are exposed as regular `LibraryItem`s so the existing frontend/player work unchanged;
 * playback is streamed from `content://` with HTTP Range support in [LocalServer].
 */
class DeviceLibrary(private val context: Context) {

    private data class Entry(val id: Long, val title: String, val sizeBytes: Long, val durationSec: Long, val relPath: String)

    private fun queryVideos(): List<Entry> {
        val projection = arrayOf(
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.RELATIVE_PATH,
        )
        val items = mutableListOf<Entry>()
        try {
            context.contentResolver.query(
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                projection,
                null,
                null,
                "${MediaStore.Video.Media.DATE_ADDED} DESC"
            )?.use { cursor: Cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(MediaStore.Video.Media._ID)
                val nameIdx = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME)
                val sizeIdx = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.SIZE)
                val durIdx = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DURATION)
                val relIdx = cursor.getColumnIndex(MediaStore.Video.Media.RELATIVE_PATH)
                while (cursor.moveToNext() && items.size < MAX_ITEMS) {
                    val id = cursor.getLong(idIdx)
                    val displayName = cursor.getString(nameIdx) ?: continue
                    items.add(
                        Entry(
                            id = id,
                            title = displayName,
                            sizeBytes = if (sizeIdx >= 0) cursor.getLong(sizeIdx) else 0L,
                            durationSec = if (durIdx >= 0) cursor.getLong(durIdx) / 1000L else 0L,
                            relPath = if (relIdx >= 0) cursor.getString(relIdx) ?: "" else "",
                        )
                    )
                }
            }
        } catch (_: Exception) {
            // Permission not granted or provider unavailable: empty library.
        }
        return items
    }

    fun isAvailable(): Boolean = hasPermission() && runCatching { queryVideos().isNotEmpty() }.getOrDefault(false)

    fun hasPermission(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val full = context.checkSelfPermission(android.Manifest.permission.READ_MEDIA_VIDEO) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
            val partial = context.checkSelfPermission("android.permission.READ_MEDIA_VISUAL_USER_SELECTED") ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
            return full || partial
        }
        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            android.Manifest.permission.READ_MEDIA_VIDEO
        } else {
            android.Manifest.permission.READ_EXTERNAL_STORAGE
        }
        return context.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED
    }

    /** Builds the `LibraryItem`-shaped payload consumed by the web app. */
    fun libraryItems(): JSONArray {
        val rows = JSONArray()
        val all = queryVideos()
        val episodeIndex = HashMap<Pair<Int, Int>, Entry>()
        for (candidate in all) {
            parseEpisode(candidate.title)?.let { episodeIndex[it] = candidate }
        }
        for (entry in all) {
            val mediaId = "device-${entry.id}"
            val title = cleanTitle(entry.title)
            val nextEpisode = nextEpisodeSibling(entry, title, episodeIndex)
            rows.put(
                JSONObject()
                    .put("id", mediaId)
                    .put("title", title)
                    .put("kind", if (isSeries(entry.title)) "Série" else "Filme")
                    .put("meta", extensionOf(entry.title).uppercase())
                    .put("detail", entry.relPath.ifBlank { entry.title })
                    .put(
                        "year",
                        Regex("(19|20)\\d{2}").find(entry.title)?.value?.toIntOrNull() ?: JSONObject.NULL
                    )
                    .put("overview", "")
                    .put("genres", JSONArray())
                    .put("posterClass", "poster-default")
                    .put("artwork", JSONObject().put("source", "none").put("verified", false))
                    .put("mediaUrl", "/api/media/$mediaId")
                    .put("mediaId", mediaId)
                    .put("durationSeconds", if (entry.durationSec > 0) entry.durationSec else JSONObject.NULL)
                    .put("subtitles", JSONArray())
                    .put("tags", JSONArray())
                    .put("sourceName", "Este aparelho")
                    .put("sourceStatus", "online")
                    .put("needsTranscode", false)
                    .put("progress", 0)
                    .put("nextEpisode", nextEpisode ?: JSONObject.NULL)
            )
        }
        return rows
    }

    /** Sequential sibling detection for simple `S01E02` / `T1E2` / `1x02` naming. */
    private fun nextEpisodeSibling(
        entry: Entry,
        cleanTitle: String,
        episodeIndex: Map<Pair<Int, Int>, Entry>,
    ): JSONObject? {
        val parsed = parseEpisode(entry.title) ?: return null
        val expected = parsed.first to (parsed.second + 1)
        val candidate = episodeIndex[expected] ?: return null
        val nextId = "device-${candidate.id}"
        return JSONObject()
            .put("title", "${seriesTitle(cleanTitle)} — T${expected.first}:E${expected.second}")
            .put("url", "/api/media/$nextId")
            .put("mediaId", nextId)
            .put("startPosition", 0)
            .put("showTitle", seriesTitle(cleanTitle))
    }

    fun mediaUriFor(mediaId: String): Uri? {
        val rawId = mediaId.removePrefix("device-").toLongOrNull() ?: return null
        return ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, rawId)
    }

    fun fileSizeFor(mediaId: String): Long {
        val uri = mediaUriFor(mediaId) ?: return 0
        return try {
            context.contentResolver.query(uri, arrayOf(MediaStore.Video.Media.SIZE), null, null, null)?.use {
                if (it.moveToFirst()) it.getLong(0) else 0
            } ?: 0
        } catch (_: Exception) {
            0
        }
    }

    fun mimeTypeFor(mediaId: String): String {
        val uri = mediaUriFor(mediaId) ?: return "video/mp4"
        return context.contentResolver.getType(uri) ?: "video/mp4"
    }

    fun openStream(mediaId: String) = runCatching {
        mediaUriFor(mediaId)?.let { context.contentResolver.openInputStream(it) }
    }.getOrNull()

    companion object {
        private const val MAX_ITEMS = 500

        fun parseEpisode(rawName: String): Pair<Int, Int>? {
            val patterns = listOf(
                Regex("(?i)S(\\d{1,2})[ ._-]?E(\\d{1,3})"),
                Regex("(?i)(\\d{1,2})x(\\d{1,3})"),
                Regex("(?i)T(\\d{1,2})[ ._-]?E(\\d{1,3})"),
            )
            for (pattern in patterns) {
                val match = pattern.find(rawName) ?: continue
                val season = match.groupValues[1].toIntOrNull() ?: continue
                val episode = match.groupValues[2].toIntOrNull() ?: continue
                return season to episode
            }
            return null
        }

        fun seriesTitle(cleanTitle: String): String =
            cleanTitle.replace(Regex("(?i)\\s*[-._ ]*S\\d{1,2}[ ._-]?E\\d{1,3}.*$"), "").trim()

        fun isSeries(rawName: String): Boolean = parseEpisode(rawName) != null

        fun extensionOf(fileName: String): String =
            fileName.substringAfterLast('.', "").lowercase().ifEmpty { "mp4" }

        /** Lightweight port of the web `cleanTitle` heuristics (release tags, dots, years). */
        fun cleanTitle(rawName: String): String {
            var value = rawName.substringBeforeLast('.')
            value = value.replace(Regex("(?i)\\[[^\\]]*\\]"), " ")
            value = value.replace(Regex("(?i)\\((?:19|20)\\d{2}\\)"), " ")
            value = value.replace(Regex("(?i)\\b(19|20)\\d{2}\\b"), " ")
            value = value.replace(
                Regex("(?i)\\b(1080p|720p|2160p|4k|bluray|brrip|webrip|web-dl|hdrip|dvdrip|x264|x265|h264|h265|hevc|aac|ac3|dublado|legendado|dual|audio|yify|repack)\\b"),
                " "
            )
            value = value.replace(Regex("(?i)(www\\.)?[a-z0-9-]+\\.(com|net|org|tv)\\b"), " ")
            value = value.replace(Regex("[._]+"), " ")
            value = value.replace(Regex("\\s{2,}"), " ").trim()
            if (value.isEmpty()) value = rawName.substringBeforeLast('.')
            return value.replaceFirstChar { it.uppercase() }
        }
    }
}
