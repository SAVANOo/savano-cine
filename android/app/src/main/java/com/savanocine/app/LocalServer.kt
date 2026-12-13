package com.savanocine.app

import android.content.Context
import android.util.Base64
import fi.iki.elonen.NanoHTTPD
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Autonomous ("modo local") HTTP server: serves the embedded frontend from `assets/www`
 * and implements the subset of the Savano Cine API that works without a PC.
 *
 * Scope: profiles, addons (install/list/remove + catalog/stream/subtitle proxying),
 * progress and a few read-only stubs. Torrent streams and local media files are out of
 * scope here (they need the Node server), so `infoHash`-only streams are filtered out.
 */
class LocalServer(context: Context, port: Int = DEFAULT_PORT) : NanoHTTPD(port) {

    private val appContext = context.applicationContext
    private val store = LocalStore(appContext)
    private val deviceLibrary = DeviceLibrary(appContext)
    private val safLibrary = SafLibrary(appContext)
    private val assets = appContext.assets

    override fun serve(session: IHTTPSession): Response {
        val uri = session.uri ?: "/"
        return try {
            if (uri.startsWith("/api/")) routeApi(session, uri) else serveAssetOrIndex(uri)
        } catch (error: Exception) {
            json(
                Response.Status.INTERNAL_ERROR,
                JSONObject().put("error", "Erro no modo local: ${error.message ?: "desconhecido"}")
            )
        }
    }

    // --- Static frontend --------------------------------------------------

    private fun serveAssetOrIndex(uri: String): Response {
        val clean = uri.substringBefore('?').trimStart('/')
        val candidate = if (clean.isEmpty()) "www/index.html" else "www/$clean"
        val mime = mimeTypeFor(candidate)
        val stream = runCatching { assets.open(candidate) }.getOrNull()
        if (stream != null) {
            return newChunkedResponse(Response.Status.OK, mime, stream)
        }
        // SPA fallback: unknown routes render the app shell.
        val index = runCatching { assets.open("www/index.html") }.getOrNull()
            ?: return newFixedLengthResponse(
                Response.Status.NOT_FOUND,
                "text/plain",
                "Frontend não embutido neste APK."
            )
        return newChunkedResponse(Response.Status.OK, "text/html; charset=utf-8", index)
    }

    private fun mimeTypeFor(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html; charset=utf-8"
        "js", "mjs" -> "text/javascript; charset=utf-8"
        "css" -> "text/css; charset=utf-8"
        "json", "webmanifest" -> "application/json; charset=utf-8"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "ico" -> "image/x-icon"
        "woff2" -> "font/woff2"
        "woff" -> "font/woff"
        "ttf" -> "font/ttf"
        "mp4" -> "video/mp4"
        "webm" -> "video/webm"
        "vtt" -> "text/vtt; charset=utf-8"
        "srt" -> "text/plain; charset=utf-8"
        else -> "application/octet-stream"
    }

    // --- API routing ------------------------------------------------------

    private fun routeApi(session: IHTTPSession, uri: String): Response {
        val method = session.method
        val q = session.parameters.mapValues { it.value?.firstOrNull() ?: "" }
        val body = runCatching {
            val map = HashMap<String, String>()
            session.parseBody(map)
            map["postData"] ?: ""
        }.getOrElse { "" }
        val bodyJson = runCatching { JSONObject(body) }.getOrNull()

        return when {
            uri == "/api/health" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("status", "ok")
                    .put("mode", "android-local")
                    .put("pinRequired", false)
                    .put("version", BuildConfig.VERSION_NAME)
            )

            uri == "/api/android/version" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("versionCode", BuildConfig.VERSION_CODE)
                    .put("versionName", BuildConfig.VERSION_NAME)
                    .put("mode", "android-local")
            )

            uri == "/api/player/capabilities" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("ffmpeg", false)
                    .put("ffprobe", false)
                    .put("transcoding", false)
                    .put("vlc", false)
                    .put("deviceLibrary", deviceLibrary.hasPermission())
                    .put("safLibrary", true)
                    .put("nativePlayer", true)
                    .put("torrent", TorrentBridge.port > 0)
                    .put("mode", "android-local")
            )

            uri == "/api/sources" -> json(Response.Status.OK, JSONArray())

            // The web client expects a plain array: MediaStore videos + the user-picked SAF folder.
            uri == "/api/library" -> json(Response.Status.OK, buildLocalLibrary())

            uri == "/api/saf/status" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("hasFolder", safLibrary.hasFolder())
                    .put("folder", safLibrary.folderLabel() ?: JSONObject.NULL)
            )

            uri == "/api/saf/forget" && method == Method.POST -> json(
                Response.Status.OK,
                JSONObject().put("ok", safLibrary.forget())
            )

            uri == "/api/library/scan" && method == Method.POST -> json(
                Response.Status.OK,
                JSONObject()
                    .put("ok", true)
                    .put("count", deviceLibrary.libraryItems().length())
                    .put("permission", deviceLibrary.hasPermission())
            )

            uri == "/api/review" -> json(Response.Status.OK, JSONArray())

            uri == "/api/artwork/candidates" -> json(Response.Status.OK, JSONArray())

            uri == "/api/catalog/history" -> json(
                Response.Status.OK,
                JSONObject().put("archived", JSONArray()).put("titleChanges", JSONArray())
            )

            uri == "/api/catalog/refresh" -> json(
                Response.Status.OK,
                JSONObject().put("state", "idle").put("mode", "android-local")
            )

            uri == "/api/auth/pin" -> json(
                Response.Status.OK,
                JSONObject().put("required", false).put("authenticated", true)
            )

            uri == "/api/telemetry/events" -> json(Response.Status.OK, JSONObject().put("ok", true))

            uri == "/api/watchlist" -> json(Response.Status.OK, JSONArray())

            uri == "/api/watchlist/toggle" || uri == "/api/watchlist/seen-episodes" ->
                json(Response.Status.OK, JSONObject().put("ok", true).put("mode", "android-local"))

            Regex("^/api/profiles/[^/]+/(tour|unlock)$").matches(uri) ->
                json(Response.Status.OK, JSONObject().put("ok", true))

            uri == "/api/recommendations" -> json(Response.Status.OK, JSONObject().put("items", JSONArray()))

            uri == "/api/discover/surprise" -> json(
                Response.Status.OK,
                JSONObject().put("items", JSONArray()).put("themes", JSONArray())
            )

            uri == "/api/social/feed" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("reviews", JSONArray())
                    .put("recommendedForMe", JSONArray())
                    .put(
                        "stats",
                        JSONObject()
                            .put("watchedCount", 0)
                            .put("reviewCount", 0)
                            .put("avgRating", 0)
                            .put("watchedHours", 0)
                            .put("favoriteGenre", JSONObject.NULL)
                            .put("achievements", JSONArray())
                    )
            )

            uri == "/api/episode-ratings" -> json(
                Response.Status.OK,
                JSONObject().put("ratings", JSONObject()).put("source", "none")
            )

            uri == "/api/addons/downloads" -> json(Response.Status.OK, JSONArray())

            uri == "/api/profiles" && method == Method.GET -> json(Response.Status.OK, store.listProfiles())

            uri == "/api/profiles" && method == Method.POST -> {
                val name = bodyJson?.optString("name") ?: ""
                val avatar = bodyJson?.optString("avatarKey") ?: "savino"
                json(Response.Status.OK, store.createProfile(name, avatar))
            }

            uri.startsWith("/api/profiles/") -> {
                val id = uri.removePrefix("/api/profiles/")
                when (method) {
                    Method.PATCH, Method.PUT -> {
                        val updated = store.updateProfile(
                            id,
                            bodyJson?.optString("name"),
                            bodyJson?.optString("avatarKey")
                        )
                        if (updated) json(Response.Status.OK, JSONObject().put("ok", true))
                        else json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Perfil não atualizado."))
                    }

                    Method.DELETE -> {
                        if (store.deleteProfile(id)) json(Response.Status.OK, JSONObject().put("deleted", true))
                        else json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Mantenha ao menos um perfil."))
                    }

                    else -> json(Response.Status.METHOD_NOT_ALLOWED, JSONObject().put("error", "Método não suportado."))
                }
            }

            uri == "/api/addons" && method == Method.GET -> json(Response.Status.OK, store.listAddons())

            uri == "/api/addons" && method == Method.POST -> installAddon(bodyJson)

            uri == "/api/addons/referencia" -> json(Response.Status.OK, referralFeed())

            uri == "/api/artwork-proxy" -> proxyArtwork(q["url"] ?: "")

            Regex("^/api/media/([^/]+)$").matches(uri) -> {
                val mediaId = uri.removePrefix("/api/media/")
                if (mediaId.startsWith("saf-")) streamSafMedia(mediaId, session)
                else streamDeviceMedia(mediaId, session)
            }

            Regex("^/api/media/[^/]+/subtitle$").matches(uri) -> {
                val token = q["file"] ?: ""
                val payload = safLibrary.subtitleStream(token)
                if (payload == null) {
                    json(Response.Status.NOT_FOUND, JSONObject().put("error", "Legenda não encontrada."))
                } else {
                    newFixedLengthResponse(Response.Status.OK, payload.second, payload.first, -1)
                        .apply { addHeader("Cache-Control", "private, max-age=3600") }
                }
            }

            Regex("^/api/media/[^/]+/subtitles$").matches(uri) -> json(Response.Status.OK, deviceSubtitlesFor(uri))

            // The player fetches `media.subtitleUrl` expecting a plain array of tracks.
            Regex("^/api/media/[^/]+/tracks$").matches(uri) -> json(
                Response.Status.OK,
                deviceSubtitlesFor(uri.replace("/tracks", "/subtitles"))
            )


            Regex("^/api/media/[^/]+/streams$").matches(uri) -> json(
                Response.Status.OK,
                JSONObject()
                    .put("duration", 0)
                    .put("needsTranscode", false)
                    .put("audio", JSONArray())
                    .put("subtitles", JSONArray())
            )

            uri.startsWith("/api/addons/progress") -> handleProgress(method, q, bodyJson, uri)

            uri == "/api/progress" -> handleLocalProgress(method, q, bodyJson)

            uri == "/api/addons/torrent-prepare" && method == Method.POST -> handleTorrentPrepare(bodyJson, q)

            uri == "/api/addons/torrent-prepare" -> json(Response.Status.OK, JSONObject().put("ok", true))

            uri == "/api/addons/torrent-status" -> handleTorrentStatus(q)

            uri == "/api/addons/torrent-info" -> handleTorrentInfo(q)

            Regex("^/api/addons/torrent-stream$").matches(uri) -> handleTorrentStream(q, session)

            uri == "/api/addons/search" -> proxySearch(q["q"] ?: "")

            uri == "/api/addons/fallback-meta" -> proxyFallbackMeta(q["type"] ?: "movie", q["id"] ?: "")

            uri == "/api/addons/streams" -> proxyStreams(q["type"] ?: "movie", q["id"] ?: "")

            uri == "/api/addons/subtitles" -> proxySubtitles(q["type"] ?: "movie", q["id"] ?: "")

            Regex("^/api/addons/([^/]+)/catalog$").matches(uri) -> {
                val addonId = uri.removePrefix("/api/addons/").removeSuffix("/catalog")
                proxyCatalog(addonId, q)
            }

            Regex("^/api/addons/([^/]+)/meta$").matches(uri) -> {
                val addonId = uri.removePrefix("/api/addons/").removeSuffix("/meta")
                proxyAddonMeta(addonId, q["type"] ?: "movie", q["id"] ?: "")
            }

            Regex("^/api/addons/([^/]+)/upgrade$").matches(uri) && method == Method.POST -> {
                val addonId = uri.removePrefix("/api/addons/").removeSuffix("/upgrade")
                upgradeAddon(addonId)
            }

            Regex("^/api/addons/([^/]+)$").matches(uri) && method == Method.DELETE -> {
                val addonId = uri.removePrefix("/api/addons/")
                if (store.deleteAddon(addonId)) json(Response.Status.OK, JSONObject().put("deleted", true))
                else json(Response.Status.NOT_FOUND, JSONObject().put("error", "Addon não encontrado."))
            }

            uri.startsWith("/api/addons/download-local") -> json(
                Response.Status.NOT_IMPLEMENTED,
                JSONObject().put("error", "Download para o acervo exige o servidor no PC.")
            )

            uri.startsWith("/api/admin") -> json(
                Response.Status.NOT_IMPLEMENTED,
                JSONObject().put("error", "Painel Admin exige o servidor no PC.")
            )

            uri.startsWith("/api/party") || uri.startsWith("/api/remote") -> json(
                Response.Status.NOT_IMPLEMENTED,
                JSONObject().put("error", "Assistir Junto e Controle Remoto exigem o servidor no PC.")
            )

            else -> json(
                Response.Status.NOT_FOUND,
                JSONObject().put("error", "Endpoint não disponível no modo local: $uri")
            )
        }
    }

    // --- Addons -----------------------------------------------------------

    private fun installAddon(body: JSONObject?): Response {
        val rawUrl = (body?.optString("manifestUrl") ?: "").trim()
        if (rawUrl.isEmpty()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Informe a URL do manifesto."))
        val normalized = rawUrl.replaceFirst(Regex("^stremio://", RegexOption.IGNORE_CASE), "https://")
        if (!normalized.startsWith("http://") && !normalized.startsWith("https://")) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "URL de manifesto inválida."))
        }
        store.addonByManifestUrl(normalized)?.let {
            return json(Response.Status.CONFLICT, JSONObject().put("error", "Este addon já está instalado."))
        }
        val manifest = fetchJson(normalized, timeoutMs = 10_000)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Não foi possível ler o manifesto do addon."))
        val id = manifest.optString("id").ifBlank { normalized.hashCode().toString() }
        val name = manifest.optString("name").ifBlank { "Addon" }
        val version = manifest.optString("version")
        store.saveAddon(id, name, normalized, version, manifest.toString())
        return json(
            Response.Status.OK,
            JSONObject().put("id", id).put("name", name).put("version", version).put("manifestUrl", normalized)
        )
    }

    private fun upgradeAddon(addonId: String): Response {
        val addon = store.findAddon(addonId)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Addon não encontrado."))
        val manifestUrl = addon.getString("manifestUrl")
        val manifest = fetchJson(manifestUrl)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Addon indisponível no momento."))
        val version = manifest.optString("version")
        store.saveAddon(
            addon.getString("id"),
            manifest.optString("name").ifBlank { addon.getString("name") },
            manifestUrl,
            version,
            manifest.toString()
        )
        return json(Response.Status.OK, JSONObject().put("ok", true).put("version", version))
    }

    /**
     * Streams a MediaStore video with HTTP Range support (the web player relies on 206
     * responses for seeking). Falls back to 200 when the client sends no Range header.
     */
    private fun streamDeviceMedia(mediaId: String, session: IHTTPSession): Response {
        val input = deviceLibrary.openStream(mediaId)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Vídeo não encontrado neste aparelho."))
        val total = deviceLibrary.fileSizeFor(mediaId)
        if (total <= 0) {
            input.close()
            return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Tamanho do vídeo indisponível."))
        }
        return streamWithRange(input, total, deviceLibrary.mimeTypeFor(mediaId), session)
    }

    private fun streamWithRange(
        input: java.io.InputStream,
        total: Long,
        mime: String,
        session: IHTTPSession
    ): Response {
        val rangeHeader = session.headers["range"] ?: session.headers.entries
            .firstOrNull { it.key.equals("range", true) }?.value
        var start = 0L
        var end = total - 1
        var status = Response.Status.OK
        if (!rangeHeader.isNullOrBlank()) {
            val match = Regex("bytes=(\\d*)-(\\d*)").find(rangeHeader)
            if (match != null) {
                val startRaw = match.groupValues[1].toLongOrNull()
                val endRaw = match.groupValues[2].toLongOrNull()
                if (startRaw != null) start = startRaw
                if (endRaw != null && endRaw in start until total) end = endRaw
                if (start >= total) {
                    runCatching { input.close() }
                    val empty = newFixedLengthResponse(Response.Status.RANGE_NOT_SATISFIABLE, "text/plain", "")
                    empty.addHeader("Content-Range", "bytes */$total")
                    return empty
                }
                status = Response.Status.PARTIAL_CONTENT
            }
        }
        val length = end - start + 1
        return try {
            var skipped = 0L
            while (skipped < start) {
                val step = input.skip(start - skipped)
                if (step <= 0) break
                skipped += step
            }
            val response = newFixedLengthResponse(status, mime, input, length)
            response.addHeader("Accept-Ranges", "bytes")
            if (status == Response.Status.PARTIAL_CONTENT) {
                response.addHeader("Content-Range", "bytes $start-$end/$total")
            }
            response.addHeader("Cache-Control", "no-store")
            response
        } catch (_: Exception) {
            runCatching { input.close() }
            json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Falha ao ler o arquivo."))
        }
    }

    // --- Torrent (Go engine) ---------------------------------------------

    private fun handleTorrentPrepare(body: JSONObject?, q: Map<String, String>): Response {
        if (TorrentBridge.port == 0) {
            return json(Response.Status.NOT_IMPLEMENTED, JSONObject().put("error", "Motor de torrent indisponível."))
        }
        val infoHash = body?.optString("infoHash")?.ifBlank { null } ?: q["infoHash"] ?: ""
        if (infoHash.isBlank()) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "infoHash é obrigatório."))
        }
        val fileIdx = body?.optInt("fileIdx", 0) ?: q["fileIdx"]?.toIntOrNull() ?: 0
        val key = TorrentBridge.add(infoHash)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Não foi possível abrir o torrent."))
        val streamUrl = TorrentBridge.streamUrl(key, fileIdx)
        return json(
            Response.Status.OK,
            JSONObject()
                .put("ok", true)
                .put("key", key)
                .put("streamUrl", streamUrl ?: JSONObject.NULL)
                .put("files", TorrentBridge.files(key)?.optJSONArray("files") ?: JSONArray())
        )
    }

    private fun handleTorrentStatus(q: Map<String, String>): Response {
        val infoHash = q["infoHash"] ?: q["key"] ?: ""
        if (infoHash.isBlank()) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "infoHash é obrigatório."))
        }
        val status = TorrentBridge.status(TorrentBridge.keyFor(infoHash))
            ?: return json(Response.Status.OK, JSONObject().put("numPeers", 0).put("progress", 0))
        return json(
            Response.Status.OK,
            JSONObject()
                .put("numPeers", status.optInt("numPeers", 0))
                .put("downloadSpeed", status.optLong("downloadSpeed", 0))
                .put("progress", status.optDouble("progress", 0.0))
                .put("downloadedBytes", status.optLong("downloadedBytes", 0))
                .put("totalBytes", status.optLong("totalBytes", 0))
                .put("cachedOnDisk", true)
                .put("name", status.optString("name"))
                .put("ready", status.optBoolean("ready", false))
        )
    }

    private fun handleTorrentInfo(q: Map<String, String>): Response {
        val infoHash = q["infoHash"] ?: q["key"] ?: ""
        if (infoHash.isBlank()) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "infoHash é obrigatório."))
        }
        val files = TorrentBridge.files(TorrentBridge.keyFor(infoHash))
        return json(
            Response.Status.OK,
            JSONObject()
                .put("duration", 0)
                .put("needsTranscode", false)
                .put("audio", JSONArray())
                .put("subtitles", JSONArray())
                .put("files", files?.optJSONArray("files") ?: JSONArray())
        )
    }

    private fun handleTorrentStream(q: Map<String, String>, session: IHTTPSession): Response {
        if (TorrentBridge.port == 0) {
            return json(Response.Status.NOT_IMPLEMENTED, JSONObject().put("error", "Motor de torrent indisponível."))
        }
        val infoHash = q["infoHash"] ?: ""
        if (infoHash.isBlank()) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "infoHash é obrigatório."))
        }
        val fileIdx = q["fileIdx"]?.toIntOrNull() ?: 0
        val key = TorrentBridge.add(infoHash)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Torrent indisponível."))
        val target = TorrentBridge.streamUrl(key, fileIdx)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Arquivo indisponível."))
        // Redirect keeps Range requests working (the player follows redirects transparently).
        val response = newFixedLengthResponse(Response.Status.REDIRECT, "text/plain", "")
        response.addHeader("Location", target)
        return response
    }

    private fun buildLocalLibrary(): JSONArray {
        val merged = JSONArray()
        val seenKeys = HashSet<String>()
        // SAF first: picked folders carry richer data (sidecar subtitles), so they win duplicates.
        for (source in listOf(safLibrary.libraryItems(), deviceLibrary.libraryItems())) {
            for (index in 0 until source.length()) {
                val entry = source.optJSONObject(index) ?: continue
                val key = entry.optString("title").lowercase() + "|" + entry.optString("year")
                if (!seenKeys.add(key)) continue
                merged.put(entry)
            }
        }
        return merged
    }

    /** Subtitle tracks attached to a local item (SAF items carry their own list). */
    private fun deviceSubtitlesFor(uri: String): JSONArray {
        val mediaId = uri.removePrefix("/api/media/").removeSuffix("/subtitles")
        if (!mediaId.startsWith("saf-")) return JSONArray()
        val items = safLibrary.libraryItems()
        for (index in 0 until items.length()) {
            val item = items.optJSONObject(index) ?: continue
            if (item.optString("id") == mediaId) return item.optJSONArray("subtitles") ?: JSONArray()
        }
        return JSONArray()
    }

    /** Streams a SAF document with HTTP Range support (same contract as device media). */
    private fun streamSafMedia(mediaId: String, session: IHTTPSession): Response {
        val uri = safLibrary.uriForMediaId(mediaId)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Arquivo da pasta não encontrado."))
        val input = safLibrary.openStream(uri)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Não foi possível abrir o arquivo."))
        val total = safLibrary.fileSizeFor(uri)
        if (total <= 0) {
            input.close()
            return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Tamanho do arquivo indisponível."))
        }
        return streamWithRange(input, total, safLibrary.mimeTypeFor(uri), session)
    }

    private val artworkCache = LinkedHashMap<String, ByteArray>(32, 0.75f, true)

    /** Streams remote artwork with a tiny LRU cache (posters are the heaviest requests on mobile). */
    private fun proxyArtwork(rawUrl: String): Response {
        val target = rawUrl.trim()
        if (target.isEmpty()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro url é obrigatório."))
        if (!target.startsWith("http://") && !target.startsWith("https://")) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "URL de imagem inválida."))
        }
        val host = runCatching { URL(target).host.lowercase() }.getOrElse { "" }
        if (host.isEmpty() || PRIVATE_HOSTS.any { host == it || host.startsWith("$it.") }) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Host de imagem não permitido."))
        }
        val cached = synchronized(artworkCache) { artworkCache[target] }
        if (cached != null) {
            return newFixedLengthResponse(
                Response.Status.OK,
                "image/jpeg",
                ByteArrayInputStream(cached),
                cached.size.toLong()
            ).apply { addHeader("Cache-Control", "public, max-age=86400") }
        }
        return try {
            val connection = (URL(target).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                requestMethod = "GET"
                setRequestProperty("User-Agent", "SavanoCine/${BuildConfig.VERSION_NAME} (Android)")
            }
            if (connection.responseCode !in 200..299) {
                connection.disconnect()
                return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Imagem indisponível."))
            }
            val mime = (connection.contentType ?: "image/jpeg").substringBefore(';').trim()
            if (!mime.startsWith("image/")) {
                connection.disconnect()
                return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Formato não suportado."))
            }
            val bytes = connection.inputStream.use { it.readBytes() }
            connection.disconnect()
            if (bytes.isEmpty() || bytes.size > MAX_ARTWORK_BYTES) {
                return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Imagem inválida."))
            }
            synchronized(artworkCache) {
                if (artworkCache.size >= MAX_ARTWORK_ENTRIES) {
                    artworkCache.keys.firstOrNull()?.let { artworkCache.remove(it) }
                }
                artworkCache[target] = bytes
            }
            newFixedLengthResponse(Response.Status.OK, mime, ByteArrayInputStream(bytes), bytes.size.toLong())
                .apply { addHeader("Cache-Control", "public, max-age=86400") }
        } catch (_: Exception) {
            json(Response.Status.NOT_FOUND, JSONObject().put("error", "Falha ao buscar imagem."))
        }
    }

    private fun referralFeed(): JSONObject {
        val raw = runCatching {
            assets.open("www/addons-referencia.json").bufferedReader().use { it.readText() }
        }.getOrNull()
        val parsed = raw?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()
        val addons = parsed.optJSONArray("addons") ?: JSONArray()
        val sanitized = JSONArray()
        for (index in 0 until addons.length()) {
            val entry = addons.optJSONObject(index) ?: continue
            val url = entry.optString("manifestUrl")
            if (!url.startsWith("http://") && !url.startsWith("https://")) continue
            if (entry.optString("category") == "stream") continue
            sanitized.put(entry)
        }
        return JSONObject()
            .put("version", parsed.optInt("version", 1))
            .put("updatedAt", parsed.optString("updatedAt").ifBlank { JSONObject.NULL })
            .put("source", if (sanitized.length() > 0) "local" else "empty")
            .put("addons", sanitized)
    }

    // --- Progress ---------------------------------------------------------

    private fun handleProgress(method: Method, q: Map<String, String>, body: JSONObject?, uri: String): Response {
        val profileId = q["profileId"] ?: body?.optString("profileId") ?: LocalStore.DEFAULT_PROFILE_ID
        return when (method) {
            Method.GET -> json(
                Response.Status.OK,
                JSONObject().put("items", store.listProgress(profileId))
            )

            Method.POST -> {
                val mediaKey = body?.optString("mediaKey") ?: ""
                if (mediaKey.isBlank()) {
                    return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "mediaKey é obrigatório."))
                }
                store.saveProgress(
                    profileId,
                    mediaKey,
                    body?.optString("title") ?: "",
                    body?.optString("poster")?.takeIf { it.isNotBlank() },
                    body?.optDouble("positionSec", 0.0) ?: 0.0,
                    body?.optDouble("durationSec", 0.0) ?: 0.0
                )
                json(Response.Status.OK, JSONObject().put("ok", true))
            }

            Method.DELETE -> {
                val mediaKey = q["mediaKey"] ?: body?.optString("mediaKey") ?: ""
                if (mediaKey.isBlank()) {
                    return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "mediaKey é obrigatório."))
                }
                json(
                    Response.Status.OK,
                    JSONObject().put("deleted", store.deleteProgress(profileId, mediaKey))
                )
            }

            else -> json(Response.Status.METHOD_NOT_ALLOWED, JSONObject().put("error", "Método não suportado: $uri"))
        }
    }

    private fun handleLocalProgress(method: Method, q: Map<String, String>, body: JSONObject?): Response = when (method) {
        Method.GET -> json(
            Response.Status.OK,
            JSONObject()
                .put("position", 0)
                .put("duration", 0)
                .put("watched", false)
                .put("mode", "android-local")
        )

        Method.POST, Method.DELETE -> json(Response.Status.OK, JSONObject().put("ok", true))
        else -> json(Response.Status.METHOD_NOT_ALLOWED, JSONObject().put("error", "Método não suportado."))
    }

    // --- Addon proxying ---------------------------------------------------

    private fun proxyCatalog(addonId: String, q: Map<String, String>): Response {
        val addon = store.findAddon(addonId)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Addon não encontrado."))
        val type = q["type"] ?: "movie"
        val catalogId = q["catalogId"] ?: "top"
        val extraParts = mutableListOf<String>()
        val search = q["search"].orEmpty()
        if (search.isNotBlank()) extraParts.add("search=" + encode(search))
        val skip = q["skip"].orEmpty().toIntOrNull() ?: 0
        if (skip > 0) extraParts.add("skip=$skip")
        val extra = if (extraParts.isEmpty()) "" else "/" + extraParts.joinToString("&")
        // Stremio catalog convention: /catalog/{type}/{id}[/{extra}].json
        val url = addonBase(addon.getString("manifestUrl")) +
            "/catalog/" + encode(type) + "/" + encode(catalogId) + extra + ".json"
        val payload = fetchJson(url)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Catálogo indisponível neste addon."))
        val metas = payload.optJSONArray("metas") ?: JSONArray()
        return json(
            Response.Status.OK,
            JSONObject().put("metas", metas).put("addonId", addonId).put("hasMore", metas.length() >= 20)
        )
    }

    private fun proxyAddonMeta(addonId: String, type: String, id: String): Response {
        val addon = store.findAddon(addonId)
            ?: return json(Response.Status.NOT_FOUND, JSONObject().put("error", "Addon não encontrado."))
        if (id.isBlank()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro id é obrigatório."))
        val payload = fetchJson(addonBase(addon.getString("manifestUrl")) + "/meta/" + encode(type) + "/" + encode(id))
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Metadados indisponíveis."))
        return json(Response.Status.OK, JSONObject().put("meta", payload.optJSONObject("meta") ?: JSONObject()))
    }

    private fun proxyFallbackMeta(type: String, id: String): Response {
        if (id.isBlank()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro id é obrigatório."))
        val url = "$CINEMETA_BASE/meta/${encode(type)}/${encode(id)}.json"
        val payload = fetchJson(url)
            ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Metadados não encontrados."))
        return json(Response.Status.OK, JSONObject().put("meta", payload.optJSONObject("meta") ?: JSONObject()))
    }

    private fun proxySearch(query: String): Response {
        val clean = query.trim()
        if (clean.isEmpty()) return json(Response.Status.OK, JSONObject().put("metas", JSONArray()))
        val type = if (clean.contains("temporada", true)) "series" else "movie"
        val url = "$CINEMETA_BASE/catalog/${encode(type)}/top/search=${encode(clean)}.json"
        val payload = fetchJson(url) ?: return json(Response.Status.OK, JSONObject().put("metas", JSONArray()))
        return json(Response.Status.OK, JSONObject().put("metas", payload.optJSONArray("metas") ?: JSONArray()))
    }

    private fun proxyStreams(type: String, id: String): Response {
        if (id.isBlank()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro id é obrigatório."))
        val streams = JSONArray()
        for (addon in installedAddons()) {
            val manifestUrl = addon.optString("manifestUrl")
            val resources = addon.optJSONArray("resources") ?: continue
            if (!supportsResource(resources, "stream")) continue
            val payload = fetchJson(addonBase(manifestUrl) + "/stream/" + encode(type) + "/" + encode(id))
                ?: continue
            val list = payload.optJSONArray("streams") ?: continue
            for (index in 0 until list.length()) {
                val stream = list.optJSONObject(index) ?: continue
                val url = stream.optString("url")
                val infoHash = stream.optString("infoHash")
                // Direct HTTP/HLS always works; torrent entries only when the Go engine is running.
                val torrentPlayable = infoHash.isNotBlank() && TorrentBridge.port > 0
                if (url.isBlank() && !torrentPlayable) continue
                streams.put(
                    JSONObject()
                        .put("url", if (url.isNotBlank()) url else "/api/addons/torrent-stream?infoHash=$infoHash&fileIdx=${stream.optInt("fileIdx", 0)}")
                        .put("infoHash", infoHash)
                        .put("fileIdx", stream.optInt("fileIdx", 0))
                        .put("name", stream.optString("name").ifBlank { addon.optString("name") })
                        .put("title", stream.optString("title"))
                        .put("addonId", addon.optString("id"))
                        .put("addonName", addon.optString("name"))
                        .put("behaviorHints", stream.optJSONObject("behaviorHints") ?: JSONObject())
                )
            }
        }
        return json(Response.Status.OK, JSONObject().put("streams", streams))
    }

    private fun proxySubtitles(type: String, id: String): Response {
        if (id.isBlank()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro id é obrigatório."))
        val subtitles = JSONArray()
        for (addon in installedAddons()) {
            val resources = addon.optJSONArray("resources") ?: continue
            if (!supportsResource(resources, "subtitles")) continue
            val payload = fetchJson(
                addonBase(addon.optString("manifestUrl")) + "/subtitles/" + encode(type) + "/" + encode(id)
            ) ?: continue
            val list = payload.optJSONArray("subtitles") ?: continue
            for (index in 0 until list.length()) {
                val sub = list.optJSONObject(index) ?: continue
                val url = sub.optString("url")
                if (url.isBlank()) continue
                subtitles.put(
                    JSONObject()
                        .put("url", url)
                        .put("lang", sub.optString("lang"))
                        .put("addonName", addon.optString("name"))
                )
            }
        }
        return json(Response.Status.OK, JSONObject().put("subtitles", subtitles))
    }

    private fun installedAddons(): List<JSONObject> {
        val list = store.listAddons()
        val result = mutableListOf<JSONObject>()
        for (index in 0 until list.length()) {
            list.optJSONObject(index)?.let { if (it.optBoolean("enabled", true)) result.add(it) }
        }
        return result
    }

    private fun supportsResource(resources: JSONArray, resource: String): Boolean {
        if (resources.length() == 0) return resource == "stream"
        for (index in 0 until resources.length()) {
            when (val entry = resources.opt(index)) {
                is String -> if (entry == resource) return true
                is JSONObject -> if (entry.optString("name") == resource) return true
            }
        }
        return false
    }

    private fun addonBase(manifestUrl: String): String {
        val trimmed = manifestUrl.trim()
        return when {
            trimmed.endsWith("/manifest.json") -> trimmed.removeSuffix("/manifest.json")
            trimmed.contains("/manifest.json") -> trimmed.substringBefore("/manifest.json")
            else -> trimmed.trimEnd('/')
        }
    }

    // --- HTTP helpers -----------------------------------------------------

    private fun fetchJson(url: String, timeoutMs: Int = 8000): JSONObject? = try {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            requestMethod = "GET"
            setRequestProperty("User-Agent", "SavanoCine/${BuildConfig.VERSION_NAME} (Android)")
            setRequestProperty("Accept", "application/json")
        }
        val code = connection.responseCode
        val text = (if (code in 200..299) connection.inputStream else connection.errorStream)
            ?.bufferedReader()?.use { it.readText() }
        connection.disconnect()
        text?.let { runCatching { JSONObject(it) }.getOrNull() }
    } catch (_: Exception) {
        null
    }

    private fun encode(value: String): String = URLEncoder.encode(value, "UTF-8")

    private fun json(status: Response.Status, payload: Any?): Response {
        val text = when (payload) {
            null -> "{}"
            is JSONObject, is JSONArray -> payload.toString()
            else -> payload.toString()
        }
        return newFixedLengthResponse(status, "application/json; charset=utf-8", text)
    }

    /** Starts the server, retrying on the next port if the default one is busy. */
    fun startLocal(): Int {
        var candidate = DEFAULT_PORT
        var lastError: Exception? = null
        while (candidate < DEFAULT_PORT + 5) {
            try {
                start(2500, false)
                return candidate
            } catch (error: Exception) {
                lastError = error
                candidate += 1
            }
        }
        throw lastError ?: IllegalStateException("Não foi possível iniciar o servidor local.")
    }

    fun shutdown() {
        store.close()
        stop()
    }

    companion object {
        const val DEFAULT_PORT = 4174
        private const val CINEMETA_BASE = "https://v3-cinemeta.strem.io"
        private const val MAX_ARTWORK_ENTRIES = 64
        private const val MAX_ARTWORK_BYTES = 4 * 1024 * 1024
        private val PRIVATE_HOSTS = listOf("localhost", "127.0.0.1", "10.0.0.0", "192.168.0.0", "169.254.169.254")
    }
}
