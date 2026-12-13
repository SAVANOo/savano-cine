package com.savanocine.app

import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.provider.DocumentsContract
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Fase 3b: user-picked folder (Android SAF / `ACTION_OPEN_DOCUMENT_TREE`).
 *
 * Videos and the `.srt`/`.vtt` files **next to them** are indexed recursively. Playback and
 * subtitles are streamed from `content://` by [LocalServer].
 */
class SafLibrary(private val context: Context) {

    private data class FileEntry(
        val uri: Uri,
        val documentId: String,
        val name: String,
        val sizeBytes: Long,
    )

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile private var cachedIndex: List<FileEntry>? = null
    @Volatile private var cachedAt: Long = 0L
    private val cacheTtlMs = 20_000L

    fun rootUri(): Uri? =
        prefs.getString(KEY_TREE_URI, null)?.let { runCatching { Uri.parse(it) }.getOrNull() }

    fun folderLabel(): String? {
        val uri = rootUri() ?: return null
        return prefs.getString(KEY_TREE_LABEL, null) ?: uri.lastPathSegment?.substringAfterLast(':')
    }

    /** True when a folder was picked **and** the persistable grant is still valid. */
    fun hasFolder(): Boolean {
        val uri = rootUri() ?: return false
        val granted = runCatching {
            context.contentResolver.persistedUriPermissions.any {
                it.uri == uri && it.isReadPermission
            }
        }.getOrDefault(false)
        if (!granted) {
            // Reinstall/revoke invalidated the grant: drop the stale folder so the UI can re-pick.
            prefs.edit().remove(KEY_TREE_URI).remove(KEY_TREE_LABEL).apply()
            invalidateCache()
            return false
        }
        return true
    }

    /** Persists the picked tree so the app keeps access after restarts (SAF persistable grant). */
    fun adoptTree(uri: Uri): Boolean {
        return try {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            context.contentResolver.takePersistableUriPermission(uri, flags and Intent.FLAG_GRANT_READ_URI_PERMISSION)
            prefs.edit()
                .putString(KEY_TREE_URI, uri.toString())
                .putString(KEY_TREE_LABEL, DocumentsContract.getTreeDocumentId(uri).substringAfterLast(':'))
                .apply()
            invalidateCache()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun forget(): Boolean {
        val uri = rootUri()
        if (uri != null) {
            runCatching {
                context.contentResolver.releasePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
        }
        prefs.edit().remove(KEY_TREE_URI).remove(KEY_TREE_LABEL).apply()
        invalidateCache()
        return true
    }

    fun invalidateCache() {
        cachedIndex = null
        cachedAt = 0L
    }

    // --- Index ------------------------------------------------------------

    private fun listChildren(treeUri: Uri, parentDocumentId: String): List<FileEntry> {
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocumentId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
        )
        val files = mutableListOf<FileEntry>()
        try {
            context.contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor: Cursor ->
                while (cursor.moveToNext()) {
                    val documentId = cursor.getString(0) ?: continue
                    val name = cursor.getString(1) ?: continue
                    val mime = cursor.getString(2) ?: ""
                    val size = if (cursor.isNull(3)) 0L else cursor.getLong(3)
                    val isDir = mime == DocumentsContract.Document.MIME_TYPE_DIR
                    if (isDir) {
                        if (files.size < MAX_FILES) files.addAll(listChildren(treeUri, documentId))
                    } else {
                        val ext = name.substringAfterLast('.', "").lowercase()
                        if (ext in VIDEO_EXTENSIONS || ext in SUBTITLE_EXTENSIONS) {
                            files.add(FileEntry(DocumentsContract.buildDocumentUriUsingTree(treeUri, documentId), documentId, name, size))
                        }
                    }
                    if (files.size >= MAX_FILES) break
                }
            }
        } catch (_: Exception) {
            // Folder became unavailable (SD card removed / permission revoked).
        }
        return files
    }

    private fun index(): List<FileEntry> {
        val now = System.currentTimeMillis()
        val cached = cachedIndex
        if (cached != null && now - cachedAt < cacheTtlMs) return cached
        val uri = rootUri() ?: return emptyList()
        val rootId = runCatching { DocumentsContract.getTreeDocumentId(uri) }.getOrNull() ?: return emptyList()
        val fresh = listChildren(uri, rootId)
        cachedIndex = fresh
        cachedAt = now
        return fresh
    }

    /** Stable base64url token for a document id (safe in query strings without slashes). */
    private fun tokenFor(documentId: String): String =
        android.util.Base64.encodeToString(
            documentId.toByteArray(Charsets.UTF_8),
            android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING
        )

    private fun documentIdFromToken(token: String): String? = runCatching {
        String(
            android.util.Base64.decode(token, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING),
            Charsets.UTF_8
        )
    }.getOrNull()

    fun mediaIdFor(documentId: String): String = "saf-${tokenFor(documentId)}"

    fun uriForMediaId(mediaId: String): Uri? {
        val token = mediaId.removePrefix("saf-")
        if (token.isEmpty()) return null
        val docId = documentIdFromToken(token) ?: return null
        val tree = rootUri() ?: return null
        return DocumentsContract.buildDocumentUriUsingTree(tree, docId)
    }

    /** Reads a subtitle next to a video and returns it converted to WebVTT. */
    fun subtitleVttFor(mediaId: String): String? {
        val token = mediaId.removePrefix("saf-")
        val docId = documentIdFromToken(token) ?: return null
        val target = index().firstOrNull { it.documentId == docId } ?: return null
        val base = target.name.substringBeforeLast('.')
        val candidates = index().filter {
            it.name.substringAfterLast('.', "").lowercase() in SUBTITLE_EXTENSIONS &&
                it.name.substringBeforeLast('.').startsWith(base)
        }
        val chosen = candidates.firstOrNull { it.name.endsWith(".vtt", true) }
            ?: candidates.firstOrNull { it.name.endsWith(".srt", true) }
            ?: return null
        val raw = runCatching {
            context.contentResolver.openInputStream(chosen.uri)?.bufferedReader()?.use { it.readText() }
        }.getOrNull() ?: return null
        return if (chosen.name.endsWith(".vtt", true)) raw else srtToVtt(raw)
    }

    fun libraryItems(): JSONArray {
        if (!hasFolder()) return JSONArray()
        val files = index()
        val videos = files.filter { it.name.substringAfterLast('.', "").lowercase() in VIDEO_EXTENSIONS }
        val subtitles = files.filter { it.name.substringAfterLast('.', "").lowercase() in SUBTITLE_EXTENSIONS }
        val rows = JSONArray()

        for (video in videos) {
            val mediaId = mediaIdFor(video.documentId)
            val title = DeviceLibrary.cleanTitle(video.name)
            val base = video.name.substringBeforeLast('.')
            val siblingSubs = subtitles.filter { it.name.substringBeforeLast('.').startsWith(base) }
            val subTracks = JSONArray()
            for (sub in siblingSubs) {
                val lang = guessSubtitleLanguage(sub.name)
                subTracks.put(
                    JSONObject()
                        .put("label", "${lang.uppercase()} (${sub.name})")
                        .put(
                            "url",
                            "/api/media/$mediaId/subtitle?file=" + URLEncoder.encode(tokenFor(sub.documentId), "UTF-8")
                        )
                )
            }
            val season = DeviceLibrary.parseEpisode(video.name)
            rows.put(
                JSONObject()
                    .put("id", mediaId)
                    .put("title", title)
                    .put("kind", if (season != null) "Série" else "Filme")
                    .put("meta", video.name.substringAfterLast('.', "mp4").uppercase())
                    .put("detail", folderLabel() ?: "Pasta do aparelho")
                    .put(
                        "year",
                        Regex("(19|20)\\d{2}").find(video.name)?.value?.toIntOrNull() ?: JSONObject.NULL
                    )
                    .put("overview", "")
                    .put("genres", JSONArray())
                    .put("posterClass", "poster-default")
                    .put("artwork", JSONObject().put("source", "none").put("verified", false))
                    .put("mediaUrl", "/api/media/$mediaId")
                    .put("subtitleUrl", "/api/media/$mediaId/tracks")
                    .put("mediaId", mediaId)
                    .put("durationSeconds", JSONObject.NULL)
                    .put("subtitles", subTracks)
                    .put("tags", JSONArray())
                    .put("sourceName", "Pasta do aparelho")
                    .put("sourceStatus", "online")
                    .put("needsTranscode", false)
                    .put("progress", 0)
                    .put("nextEpisode", JSONObject.NULL)
                    .put("safDocumentId", video.documentId)
            )
        }
        return rows
    }

    fun fileSizeFor(uri: Uri): Long = runCatching {
        context.contentResolver.query(uri, arrayOf(DocumentsContract.Document.COLUMN_SIZE), null, null, null)?.use {
            if (it.moveToFirst() && !it.isNull(0)) it.getLong(0) else 0
        } ?: 0
    }.getOrDefault(0)

    fun mimeTypeFor(uri: Uri): String =
        runCatching { context.contentResolver.getType(uri) }.getOrNull() ?: "video/mp4"

    fun openStream(uri: Uri) = runCatching { context.contentResolver.openInputStream(uri) }.getOrNull()

    fun subtitleStream(token: String): Pair<java.io.InputStream, String>? {
        val docId = documentIdFromToken(token) ?: return null
        val tree = rootUri() ?: return null
        val uri = DocumentsContract.buildDocumentUriUsingTree(tree, docId)
        val raw = runCatching {
            context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
        }.getOrNull() ?: return null
        val isVtt = runCatching { context.contentResolver.getType(uri) }.getOrNull()?.contains("vtt") == true
        val text = if (isVtt) raw else srtToVtt(raw)
        return java.io.ByteArrayInputStream(text.toByteArray(Charsets.UTF_8)) to "text/vtt; charset=utf-8"
    }

    companion object {
        private const val PREFS_NAME = "savano_saf_prefs"
        private const val KEY_TREE_URI = "tree_uri"
        private const val KEY_TREE_LABEL = "tree_label"
        private const val MAX_FILES = 2000
        private val VIDEO_EXTENSIONS = setOf("mp4", "mkv", "webm", "avi", "mov", "m4v", "ts", "m2ts")
        private val SUBTITLE_EXTENSIONS = setOf("srt", "vtt")

        /** Converts SRT cues to WebVTT (timestamps use `.` and the payload gets a header). */
        fun srtToVtt(srt: String): String {
            val normalized = srt.replace("\r\n", "\n").replace('\r', '\n').trim()
            if (normalized.startsWith("WEBVTT")) return normalized
            val body = normalized
                .replace(Regex("(?m)^(\\d+)\\s*$"), "")
                .replace(Regex("(\\d{2}:\\d{2}:\\d{2}),(\\d{3})"), "$1.$2")
                .trim()
            return "WEBVTT\n\n$body\n"
        }

        fun guessSubtitleLanguage(fileName: String): String {
            val lower = fileName.lowercase()
            return when {
                Regex("(pob|por|pt[-_. ]?br|brazil|dublado)").containsMatchIn(lower) -> "pt-br"
                Regex("(\\bpt\\b|portugu)").containsMatchIn(lower) -> "pt"
                Regex("(\\beng\\b|\\ben\\b|english)").containsMatchIn(lower) -> "en"
                Regex("(\\bspa\\b|\\bes\\b|spanish|latino)").containsMatchIn(lower) -> "es"
                else -> "sub"
            }
        }
    }
}
