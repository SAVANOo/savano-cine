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
import java.security.SecureRandom
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Autonomous ("modo local") HTTP server: serves the embedded frontend from `assets/www`
 * and implements the subset of the Savano Cine API that works without a PC.
 *
 * Scope: profiles, addons (install/list/remove + catalog/stream/subtitle proxying),
 * progress and a few read-only stubs. Torrent streams and local media files are out of
 * scope here (they need the Node server), so `infoHash`-only streams are filtered out.
 */
class LocalServer(
    context: Context,
    port: Int = DEFAULT_PORT,
    private val authToken: String = tokenFor(context),
) : NanoHTTPD("127.0.0.1", port) {

    private val appContext = context.applicationContext
    private val store = LocalStore(appContext)
    private val deviceLibrary = DeviceLibrary(appContext)
    private val safLibrary = SafLibrary(appContext)
    private val assets = appContext.assets

    override fun serve(session: IHTTPSession): Response {
        val uri = session.uri ?: "/"
        if (!isAuthorized(session)) {
            return json(Response.Status.UNAUTHORIZED, JSONObject().put("error", "Acesso local não autorizado."))
        }
        val response = try {
            if (uri.startsWith("/api/")) routeApi(session, uri) else serveAssetOrIndex(uri)
        } catch (error: Exception) {
            json(
                Response.Status.INTERNAL_ERROR,
                JSONObject().put("error", "Erro no modo local: ${error.message ?: "desconhecido"}")
            )
        }
        if (!hasTokenCookie(session)) {
            response.addHeader("Set-Cookie", "sc_local_token=$authToken; Path=/; SameSite=Strict; HttpOnly")
        }
        return response
    }

    private fun isAuthorized(session: IHTTPSession): Boolean {
        val header = session.headers["x-savano-token"]
        if (header == authToken) return true
        if (hasTokenCookie(session)) return true
        val queryToken = session.parameters["token"]?.firstOrNull()
        return queryToken == authToken
    }

    private fun hasTokenCookie(session: IHTTPSession): Boolean {
        val cookie = session.headers["cookie"] ?: return false
        return cookie.split(';').any { part ->
            val trimmed = part.trim()
            trimmed.startsWith("sc_local_token=") && trimmed.removePrefix("sc_local_token=") == authToken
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
        if (body.length > 2_000_000) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Corpo da requisição muito grande."))
        }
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
            uri == "/api/library" -> json(Response.Status.OK, buildLocalLibrary(q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID))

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

            uri == "/api/auth/pin" && method == Method.PUT -> json(
                Response.Status.BAD_REQUEST,
                JSONObject().put("error", "No modo local o servidor só escuta em 127.0.0.1 com token; não há PIN de túnel para configurar.")
            )

            uri == "/api/auth/pin" -> json(
                Response.Status.OK,
                JSONObject()
                    .put("required", false)
                    .put("authenticated", true)
                    .put("source", "none")
                    .put("defaultPinInUse", false)
                    .put("mode", "local")
            )

            uri == "/api/telemetry/events" && method == Method.POST -> {
                val events = bodyJson?.optJSONArray("events") ?: JSONArray()
                json(Response.Status.OK, JSONObject().put("accepted", store.appendTelemetry(events)))
            }

            uri == "/api/telemetry/events" && method == Method.GET ->
                json(Response.Status.OK, store.listTelemetry(
                    limit = q["limit"]?.toIntOrNull() ?: 80,
                    category = q["category"]
                ))

            uri == "/api/telemetry/events" && method == Method.DELETE ->
                json(Response.Status.OK, JSONObject().put("deleted", store.clearTelemetry()))

            uri == "/api/telemetry/summary" ->
                json(Response.Status.OK, store.telemetrySummary(q["hours"]?.toIntOrNull() ?: 24))

            uri == "/api/session" -> json(
                Response.Status.OK,
                JSONObject().put("authenticated", true).put("profileId", LocalStore.DEFAULT_PROFILE_ID).put("isAdmin", true)
            )

            uri == "/api/session/profile" -> {
                val profileId = bodyJson?.optString("profileId") ?: LocalStore.DEFAULT_PROFILE_ID
                val response = json(
                    Response.Status.OK,
                    JSONObject().put("authenticated", true).put("profileId", profileId)
                )
                response.addHeader("Set-Cookie", "sc_profile_session=${URLEncoder.encode(profileId, "UTF-8")}; Path=/; SameSite=Lax; Max-Age=604800")
                response
            }

            uri == "/api/config/keys/status" -> json(
                Response.Status.OK,
                JSONObject().put(
                    "keys",
                    JSONObject()
                        .put("tmdb_api_key", JSONObject().put("configured", false).put("source", "none"))
                        .put("opensubtitles_api_key", JSONObject().put("configured", false).put("source", "none"))
                        .put("opensubtitles_user_agent", JSONObject().put("configured", false).put("source", "none"))
                )
            )

            uri.startsWith("/api/config/keys") -> json(
                Response.Status.NOT_IMPLEMENTED,
                JSONObject().put("error", "Chaves TMDB/OpenSubtitles são usadas pelo servidor no PC.")
            )

            uri == "/api/watchlist" -> json(
                Response.Status.OK,
                store.listWatchlist(q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID)
            )

            uri == "/api/watchlist/toggle" && method == Method.POST -> {
                val profileId = bodyJson?.optString("profileId") ?: LocalStore.DEFAULT_PROFILE_ID
                val targetType = bodyJson?.optString("targetType") ?: "movie"
                val targetId = bodyJson?.optString("targetId") ?: ""
                if (targetId.isBlank()) {
                    json(Response.Status.BAD_REQUEST, JSONObject().put("error", "targetId é obrigatório."))
                } else {
                    val added = store.toggleWatchlist(profileId, targetType, targetId)
                    json(Response.Status.OK, JSONObject().put("added", added))
                }
            }

            uri == "/api/watchlist/seen-episodes" ->
                json(Response.Status.OK, JSONObject().put("ok", true).put("mode", "android-local"))

            Regex("^/api/profiles/[^/]+/unlock$").matches(uri) && method == Method.POST -> {
                val profileId = uri.removePrefix("/api/profiles/").removeSuffix("/unlock")
                val password = bodyJson?.optString("password").orEmpty()
                if (store.verifyProfilePassword(profileId, password)) {
                    json(Response.Status.OK, JSONObject().put("unlocked", true).put("profileId", profileId))
                } else {
                    json(Response.Status.UNAUTHORIZED, JSONObject().put("error", "Senha do perfil incorreta."))
                }
            }

            Regex("^/api/profiles/[^/]+/tour$").matches(uri) ->
                json(Response.Status.OK, JSONObject().put("ok", true))

            uri == "/api/rating" && method == Method.GET ->
                json(Response.Status.OK, store.listRatings(q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID))

            uri == "/api/rating" && method == Method.POST -> {
                val profileId = bodyJson?.optString("profileId") ?: LocalStore.DEFAULT_PROFILE_ID
                val mediaKey = bodyJson?.optString("mediaId")?.ifBlank { bodyJson?.optString("mediaKey") } ?: ""
                if (mediaKey.isBlank()) {
                    json(Response.Status.BAD_REQUEST, JSONObject().put("error", "mediaId é obrigatório."))
                } else {
                    store.saveRating(
                        profileId,
                        mediaKey,
                        bodyJson?.optDouble("score", 0.0) ?: 0.0,
                        bodyJson?.optString("review")
                    )
                    json(Response.Status.OK, JSONObject().put("ok", true))
                }
            }

            uri == "/api/progress/season" && method == Method.POST -> {
                val profileId = bodyJson?.optString("profileId") ?: LocalStore.DEFAULT_PROFILE_ID
                val watched = bodyJson?.optBoolean("watched", false) ?: false
                val ids = bodyJson?.optJSONArray("mediaIds") ?: JSONArray()
                val list = (0 until ids.length()).mapNotNull { ids.optString(it).takeIf { value -> value.isNotBlank() } }
                json(Response.Status.OK, JSONObject().put("updated", store.markSeasonWatched(profileId, list, watched)))
            }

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
                val id = bodyJson?.optString("id").orEmpty()
                val name = bodyJson?.optString("name") ?: ""
                val avatar = bodyJson?.optString("avatarKey") ?: "savino"
                val isKids = bodyJson?.optBoolean("isKids", false) ?: false
                val password = bodyJson?.optString("password").orEmpty()
                val clearPassword = bodyJson?.optBoolean("clearPassword", false) ?: false
                if (id.isNotBlank()) {
                    val updated = store.updateProfile(id, name, avatar, isKids, password.ifBlank { null }, clearPassword)
                    if (updated) {
                        json(Response.Status.OK, JSONObject().put("ok", true).put("id", id))
                    } else {
                        json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Perfil não atualizado."))
                    }
                } else {
                    json(Response.Status.OK, store.createProfile(name, avatar, isKids, password.ifBlank { null }))
                }
            }

            uri.startsWith("/api/profiles/") -> {
                val id = uri.removePrefix("/api/profiles/")
                when (method) {
                    Method.PATCH, Method.PUT -> {
                        val updated = store.updateProfile(
                            id,
                            bodyJson?.optString("name"),
                            bodyJson?.optString("avatarKey"),
                            if (bodyJson?.has("isKids") == true) bodyJson.optBoolean("isKids", false) else null,
                            bodyJson?.optString("password")?.ifBlank { null },
                            bodyJson?.optBoolean("clearPassword", false) ?: false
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

            Regex("^/api/media/[^/]+/subtitles/search$").matches(uri) -> {
                val type = q["type"] ?: "movie"
                val id = q["id"] ?: ""
                if (id.isBlank()) {
                    json(Response.Status.BAD_REQUEST, JSONObject().put("error", "id é obrigatório."))
                } else {
                    json(
                        Response.Status.OK,
                        JSONObject()
                            .put("configured", false)
                            .put("provider", "addons")
                            .put("results", JSONArray())
                            .put("message", "Busca OpenSubtitles exige chave no servidor do PC; use as legendas dos addons no player.")
                    )
                }
            }

            Regex("^/api/media/[^/]+/subtitles/download$").matches(uri) && method == Method.POST ->
                json(Response.Status.NOT_IMPLEMENTED, JSONObject().put("error", "Baixar legenda para o acervo exige o servidor no PC."))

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

            uri == "/api/addons/http-proxy" -> proxyHttpStream(q, session)

            uri == "/api/addons/http-transcode" -> json(
                Response.Status.NOT_IMPLEMENTED,
                JSONObject().put("error", "Transcode exige o servidor no PC. Use uma fonte HTTP direta.")
            )

            uri == "/api/addons/subtitle-proxy" -> proxySubtitle(q, session)

            Regex("^/api/addons/([^/]+)/catalog$").matches(uri) -> {
                val addonId = uri.removePrefix("/api/addons/").removeSuffix("/catalog")
                proxyCatalog(addonId, q)
            }

            Regex("^/api/addons/([^/]+)/meta$").matches(uri) -> {
                val addonId = uri.removePrefix("/api/addons/").removeSuffix("/meta")
                proxyAddonMeta(addonId, q["type"] ?: "movie", q["id"] ?: "")
            }

            Regex("^/api/addons/([^/]+)$").matches(uri) && method == Method.PATCH -> {
                val addonId = uri.removePrefix("/api/addons/")
                var changed = false
                val enabledRaw = if (bodyJson?.has("enabled") == true) {
                    bodyJson.optBoolean("enabled", true).toString()
                } else {
                    q["enabled"]
                }
                if (enabledRaw != null) {
                    changed = store.setAddonEnabled(addonId, enabledRaw.toBoolean()) || changed
                }
                val languageRaw = if (bodyJson?.has("languageTag") == true) {
                    bodyJson.optString("languageTag")
                } else {
                    q["languageTag"]
                }
                if (!languageRaw.isNullOrBlank()) {
                    changed = store.setAddonLanguage(addonId, languageRaw) || changed
                }
                if (changed) json(Response.Status.OK, JSONObject().put("ok", true))
                else json(Response.Status.NOT_FOUND, JSONObject().put("error", "Addon não encontrado."))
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
        val host = runCatching { URL(normalized).host }.getOrNull().orEmpty()
        if (host.isBlank() || isPrivateHost(host)) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Host de addon não permitido."))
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

    private fun buildLocalLibrary(profileId: String): JSONArray {
        val progressMap = HashMap<String, Pair<Double, Double>>()
        val progressRows = store.listProgress(profileId)
        for (index in 0 until progressRows.length()) {
            val row = progressRows.optJSONObject(index) ?: continue
            progressMap[row.optString("mediaKey")] = row.optDouble("positionSec", 0.0) to row.optDouble("durationSec", 0.0)
        }
        val watchSet = HashSet<String>()
        val watchRows = store.listWatchlist(profileId)
        for (index in 0 until watchRows.length()) {
            watchRows.optJSONObject(index)?.optString("targetId")?.let { watchSet.add(it) }
        }
        val ratingMap = HashMap<String, Double>()
        val ratingRows = store.listRatings(profileId)
        for (index in 0 until ratingRows.length()) {
            val row = ratingRows.optJSONObject(index) ?: continue
            ratingMap[row.optString("mediaKey")] = row.optDouble("score", 0.0)
        }

        val merged = JSONArray()
        val seenKeys = HashSet<String>()
        // SAF first: picked folders carry richer data (sidecar subtitles), so they win duplicates.
        for (source in listOf(safLibrary.libraryItems(), deviceLibrary.libraryItems())) {
            for (index in 0 until source.length()) {
                val entry = source.optJSONObject(index) ?: continue
                val key = entry.optString("title").lowercase() + "|" + entry.optString("year")
                if (!seenKeys.add(key)) continue
                val mediaKey = entry.optString("mediaId")
                val progress = progressMap[mediaKey]
                val pct = if (progress != null && progress.second > 0) {
                    ((progress.first / progress.second) * 100.0).coerceIn(0.0, 100.0)
                } else 0.0
                entry.put("progress", pct)
                entry.put("inWatchlist", watchSet.contains(mediaKey) || watchSet.contains(entry.optString("id")))
                entry.put(
                    "rating",
                    ratingMap[mediaKey]?.let { JSONObject().put("score", it) } ?: JSONObject.NULL
                )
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
    private var artworkBytes = 0L
    private val artworkDiskCache by lazy { ArtworkCache(appContext) }

    /** Serves remote artwork from the disk cache (persists across restarts), then memory, then network. */
    private fun proxyArtwork(rawUrl: String): Response {
        val target = rawUrl.trim()
        if (target.isEmpty()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro url é obrigatório."))
        if (!target.startsWith("http://") && !target.startsWith("https://")) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "URL de imagem inválida."))
        }
        val host = runCatching { URL(target).host.lowercase() }.getOrElse { "" }
        if (host.isEmpty() || isPrivateHost(host)) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Host de imagem não permitido."))
        }
        artworkDiskCache.read(target)?.let { file ->
            return runCatching {
                newFixedLengthResponse(
                    Response.Status.OK,
                    ArtworkCache.mimeFor(file),
                    file.inputStream(),
                    file.length()
                ).apply {
                    addHeader("Cache-Control", "public, max-age=86400")
                    addHeader("X-Artwork-Cache", "disk")
                }
            }.getOrNull() ?: json(Response.Status.NOT_FOUND, JSONObject().put("error", "Imagem indisponível."))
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
                setRequestProperty("User-Agent", BROWSER_UA)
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
                while (artworkCache.isNotEmpty() &&
                    (artworkCache.size >= MAX_ARTWORK_ENTRIES || artworkBytes + bytes.size > MAX_ARTWORK_TOTAL)
                ) {
                    val oldest = artworkCache.keys.firstOrNull() ?: break
                    artworkCache.remove(oldest)?.let { artworkBytes -= it.size }
                }
                artworkCache[target] = bytes
                artworkBytes += bytes.size
            }
            runCatching { artworkDiskCache.write(target, bytes, mime) }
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
            Method.GET -> json(Response.Status.OK, store.listProgress(profileId))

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
                    if (body?.has("positionSec") == true) body.optDouble("positionSec", 0.0) else body?.optDouble("position", 0.0) ?: 0.0,
                    if (body?.has("durationSec") == true) body.optDouble("durationSec", 0.0) else body?.optDouble("duration", 0.0) ?: 0.0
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
        Method.GET -> {
            val profileId = q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID
            val mediaKey = q["mediaId"] ?: q["mediaKey"] ?: ""
            val row = if (mediaKey.isBlank()) null else store.progressFor(profileId, mediaKey)
            json(
                Response.Status.OK,
                JSONObject()
                    .put("position", row?.optDouble("positionSec", 0.0) ?: 0.0)
                    .put("duration", row?.optDouble("durationSec", 0.0) ?: 0.0)
                    .put("watched", false)
                    .put("mode", "android-local")
            )
        }

        Method.POST -> {
            val profileId = body?.optString("profileId") ?: q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID
            val mediaKey = (body?.optString("mediaId") ?: body?.optString("mediaKey") ?: q["mediaId"] ?: q["mediaKey"] ?: "")
            if (mediaKey.isBlank()) {
                json(Response.Status.BAD_REQUEST, JSONObject().put("error", "mediaId é obrigatório."))
            } else {
                store.saveProgress(
                    profileId,
                    mediaKey,
                    body?.optString("title") ?: "",
                    body?.optString("poster")?.takeIf { it.isNotBlank() },
                    if (body?.has("positionSec") == true) body.optDouble("positionSec", 0.0) else body?.optDouble("position", 0.0) ?: 0.0,
                    if (body?.has("durationSec") == true) body.optDouble("durationSec", 0.0) else body?.optDouble("duration", 0.0) ?: 0.0
                )
                json(Response.Status.OK, JSONObject().put("ok", true))
            }
        }

        Method.DELETE -> {
            val profileId = q["profileId"] ?: LocalStore.DEFAULT_PROFILE_ID
            val mediaKey = q["mediaId"] ?: q["mediaKey"] ?: body?.optString("mediaId") ?: ""
            json(
                Response.Status.OK,
                JSONObject().put("deleted", mediaKey.isNotBlank() && store.deleteProgress(profileId, mediaKey))
            )
        }

        else -> json(Response.Status.METHOD_NOT_ALLOWED, JSONObject().put("error", "Método não suportado."))
    }


    // --- Reverse proxies (mode local) -------------------------------------

    private fun proxyHttpStream(q: Map<String, String>, session: IHTTPSession): Response {
        val target = q["url"] ?: ""
        val parsed = runCatching { URL(target) }.getOrNull()
            ?: return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "URL inválida."))
        if (parsed.protocol != "http" && parsed.protocol != "https") {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Protocolo não suportado."))
        }
        if (isPrivateHost(parsed.host)) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Host não permitido."))
        }
        val headers = runCatching { JSONObject(q["headers"] ?: "{}") }.getOrNull()
        return try {
            val conn = (parsed.openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 20_000
                instanceFollowRedirects = true
                requestMethod = "GET"
                setRequestProperty("User-Agent", BROWSER_UA)
                setRequestProperty("Accept", "*/*")
                headers?.keys()?.forEach { key ->
                    if (key.equals("referer", true) || key.equals("user-agent", true) ||
                        key.equals("origin", true) || key.equals("accept", true)
                    ) {
                        val value = headers.optString(key)
                        if (value.isNotBlank()) setRequestProperty(key, value)
                    }
                }
            }
            if (isPrivateHost(conn.url.host)) {
                conn.disconnect()
                return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Redirecionamento para host privado bloqueado."))
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Redirecionamento sem destino."))
                }
                val next = runCatching { URL(URL(target), location) }.getOrNull()
                    ?: return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Redirecionamento inválido."))
                if ((next.protocol != "http" && next.protocol != "https") || isPrivateHost(next.host)) {
                    return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Redirecionamento para host privado bloqueado."))
                }
                val hop = q["_hop"]?.toIntOrNull() ?: 0
                if (hop >= 5) {
                    return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Muitos redirecionamentos."))
                }
                val nextQ = q.toMutableMap().apply {
                    put("url", next.toString())
                    put("_hop", (hop + 1).toString())
                }
                return proxyHttpStream(nextQ, session)
            }
            if (code !in 200..299) {
                conn.disconnect()
                return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "A fonte respondeu HTTP $code."))
            }
            val mime = (conn.contentType ?: "application/octet-stream").substringBefore(';').trim()
            val looksHls = mime.contains("mpegurl", true) || parsed.path.lowercase().endsWith(".m3u8")
            if (looksHls) {
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val base = conn.url
                val rewritten = text.split("\n").joinToString("\n") { line ->
                    val trimmed = line.trim()
                    if (trimmed.isEmpty() || trimmed.startsWith("#")) {
                        line
                    } else {
                        runCatching {
                            val abs = URL(base, trimmed).toString()
                            val params = "url=" + URLEncoder.encode(abs, "UTF-8") +
                                (q["headers"]?.takeIf { it.isNotBlank() }?.let { "&headers=" + URLEncoder.encode(it, "UTF-8") } ?: "")
                            "/api/addons/http-proxy?$params"
                        }.getOrDefault(line)
                    }
                }
                return newFixedLengthResponse(
                    Response.Status.OK,
                    "application/vnd.apple.mpegurl; charset=utf-8",
                    rewritten
                ).apply { addHeader("Cache-Control", "no-store") }
            }
            val total = conn.contentLengthLong
            if (total <= 0) {
                return newChunkedResponse(Response.Status.OK, mime, conn.inputStream)
                    .apply { addHeader("Cache-Control", "no-store") }
            }
            streamWithRange(conn.inputStream, total, mime, session)
        } catch (error: Exception) {
            json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Falha ao carregar stream: ${error.message ?: "erro"}"))
        }
    }

    private fun proxySubtitle(q: Map<String, String>, session: IHTTPSession): Response {
        val target = q["url"] ?: ""
        val parsed = runCatching { URL(target) }.getOrNull()
            ?: return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "URL de legenda inválida."))
        if (parsed.protocol != "http" && parsed.protocol != "https") {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Protocolo não suportado."))
        }
        if (isPrivateHost(parsed.host)) {
            return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Host não permitido."))
        }
        return try {
            val conn = (parsed.openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 15_000
                setRequestProperty("User-Agent", BROWSER_UA)
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                val next = location?.let { runCatching { URL(URL(target), it) }.getOrNull() }
                if (next == null || (next.protocol != "http" && next.protocol != "https") || isPrivateHost(next.host)) {
                    return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Redirecionamento de legenda inválido."))
                }
                val nextQ = q.toMutableMap().apply { put("url", next.toString()) }
                return proxySubtitle(nextQ, session)
            }
            if (code !in 200..299) {
                conn.disconnect()
                return json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Falha ao baixar legenda externa."))
            }
            val raw = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()
            if (raw.length > 2_000_000) {
                return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Legenda muito grande."))
            }
            val isDownload = q["download"] == "1"
            val vtt = if (raw.trimStart().startsWith("WEBVTT")) raw else SafLibrary.srtToVtt(raw)
            if (isDownload) {
                val filename = (q["filename"] ?: "legenda.vtt").replace(Regex("[^a-zA-Z0-9._-]"), "_")
                newFixedLengthResponse(Response.Status.OK, "text/vtt; charset=utf-8", vtt).apply {
                    addHeader("Content-Disposition", "attachment; filename=\"$filename\"")
                }
            } else {
                newFixedLengthResponse(Response.Status.OK, "text/vtt; charset=utf-8", vtt).apply {
                    addHeader("Cache-Control", "public, max-age=3600")
                }
            }
        } catch (_: Exception) {
            json(Response.Status.INTERNAL_ERROR, JSONObject().put("error", "Erro ao buscar legenda externa."))
        }
    }

    private fun collectAddonSubtitles(type: String, id: String): JSONArray {
        val out = JSONArray()
        for (addon in installedAddons()) {
            val resources = addon.optJSONArray("resources") ?: continue
            if (!supportsResource(resources, "subtitles")) continue
            val payload = fetchJson(
                addonBase(addon.optString("manifestUrl")) + "/subtitles/" + encode(type) + "/" + encode(id) + ".json"
            ) ?: continue
            val list = payload.optJSONArray("subtitles") ?: continue
            for (index in 0 until list.length()) {
                val sub = list.optJSONObject(index) ?: continue
                val url = sub.optString("url")
                if (url.isBlank()) continue
                out.put(
                    JSONObject()
                        .put("url", url)
                        .put("lang", sub.optString("lang"))
                        .put("addonName", addon.optString("name"))
                )
            }
        }
        return out
    }

    private fun isPrivateHost(host: String): Boolean {
        val clean = host.trim().lowercase()
        if (clean.isEmpty() || clean == "localhost" || clean == "0.0.0.0") return true
        return try {
            java.net.InetAddress.getAllByName(clean).any { address ->
                address.isAnyLocalAddress || address.isLoopbackAddress ||
                    address.isLinkLocalAddress || address.isSiteLocalAddress ||
                    (address.address.isNotEmpty() && (address.address[0].toInt() and 0xfe) == 0xfc)
            }
        } catch (_: Exception) {
            true
        }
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
        val payload = fetchJsonCached(url)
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
        val payload = fetchJsonCached(addonBase(addon.getString("manifestUrl")) + "/meta/" + encode(type) + "/" + encode(id) + ".json")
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

    private val addonPool = Executors.newFixedThreadPool(4)

    private fun proxyStreams(type: String, id: String): Response {
        if (id.isBlank()) return json(Response.Status.BAD_REQUEST, JSONObject().put("error", "Parâmetro id é obrigatório."))
        val addons = installedAddons()
        val tasks = addons.mapNotNull { addon ->
            val resources = addon.optJSONArray("resources") ?: return@mapNotNull null
            if (!supportsResource(resources, "stream")) return@mapNotNull null
            val manifestUrl = addon.optString("manifestUrl")
            if (manifestUrl.isBlank()) return@mapNotNull null
            Callable {
                val payload = fetchJson(addonBase(manifestUrl) + "/stream/" + encode(type) + "/" + encode(id) + ".json")
                    ?: return@Callable emptyList<JSONObject>()
                val list = payload.optJSONArray("streams") ?: return@Callable emptyList<JSONObject>()
                val out = mutableListOf<JSONObject>()
                for (streamIndex in 0 until list.length()) {
                    val stream = list.optJSONObject(streamIndex) ?: continue
                    val url = stream.optString("url")
                    val infoHash = stream.optString("infoHash")
                    val torrentPlayable = infoHash.isNotBlank() && TorrentBridge.port > 0
                    if (url.isBlank() && !torrentPlayable) continue
                    val titleText = "${stream.optString("name")} ${stream.optString("title")}"
                    val seeders = Regex("(?:👤|👥|seeds?:?|seeders?:?)\\s*(\\d+)", RegexOption.IGNORE_CASE)
                        .find(titleText)?.groupValues?.getOrNull(1)?.toIntOrNull()
                    val size = Regex("(\\d+(?:[.,]\\d+)?\\s*(?:GB|MB|GiB|MiB))", RegexOption.IGNORE_CASE)
                        .find(titleText)?.groupValues?.getOrNull(1)
                    val trackers = mutableListOf<String>()
                    stream.optJSONArray("sources")?.let { sources ->
                        for (sIndex in 0 until sources.length()) {
                            val entry = sources.optString(sIndex)
                            if (entry.startsWith("tracker:")) trackers.add(entry.removePrefix("tracker:"))
                        }
                    }
                    val proxyHeaders = stream.optJSONObject("behaviorHints")
                        ?.optJSONObject("proxyHeaders")
                        ?.optJSONObject("request")
                    out.add(
                        JSONObject()
                            .put("url", if (url.isNotBlank()) url else "/api/addons/torrent-stream?infoHash=$infoHash&fileIdx=${stream.optInt("fileIdx", 0)}")
                            .put("infoHash", infoHash)
                            .put("fileIdx", stream.optInt("fileIdx", 0))
                            .put("name", stream.optString("name").ifBlank { addon.optString("name") })
                            .put("title", stream.optString("title"))
                            .put("addonId", addon.optString("id"))
                            .put("addonName", addon.optString("name"))
                            .put("addonLanguage", addon.optString("resolvedLanguage", "multi"))
                            .put("isDirectHttp", url.startsWith("http://") || url.startsWith("https://"))
                            .put("notWebReady", stream.optJSONObject("behaviorHints")?.optBoolean("notWebReady", false) ?: false)
                            .put("proxyHeaders", proxyHeaders?.let { headers ->
                                JSONObject().apply {
                                    headers.keys().forEach { key ->
                                        if (key.equals("referer", true) || key.equals("user-agent", true) ||
                                            key.equals("origin", true) || key.equals("accept", true)
                                        ) {
                                            put(key, headers.optString(key))
                                        }
                                    }
                                }.takeIf { it.length() > 0 }
                            } ?: JSONObject.NULL)
                            .put("seeders", seeders ?: JSONObject.NULL)
                            .put("sizeLabel", size ?: JSONObject.NULL)
                            .put("trackers", JSONArray(trackers.take(12)))
                            .put("behaviorHints", stream.optJSONObject("behaviorHints") ?: JSONObject())
                    )
                }
                out
            }
        }
        val streams = JSONArray()
        try {
            val futures = addonPool.invokeAll(tasks, 10, TimeUnit.SECONDS)
            for (future in futures) {
                runCatching { future.get() }.getOrNull()?.forEach { streams.put(it) }
            }
        } catch (_: Exception) {
            // return what we have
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
                addonBase(addon.optString("manifestUrl")) + "/subtitles/" + encode(type) + "/" + encode(id) + ".json"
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

    private val jsonCache = HashMap<String, Pair<Long, JSONObject>>()

    private fun fetchJsonCached(url: String, ttlMs: Long = 300_000L, timeoutMs: Int = 8000): JSONObject? {
        val now = System.currentTimeMillis()
        synchronized(jsonCache) {
            val hit = jsonCache[url]
            if (hit != null && now - hit.first < ttlMs) return hit.second
        }
        val fresh = fetchJson(url, timeoutMs) ?: return null
        synchronized(jsonCache) {
            if (jsonCache.size > 120) jsonCache.clear()
            jsonCache[url] = now to fresh
        }
        return fresh
    }

    private fun fetchJson(url: String, timeoutMs: Int = 8000): JSONObject? {
        return try {
            val connection = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                requestMethod = "GET"
                setRequestProperty("User-Agent", BROWSER_UA)
                setRequestProperty("Accept", "application/json")
            }
            val code = connection.responseCode
            val text = (if (code in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader()?.use { it.readText() }
            connection.disconnect()
            if (text == null || text.length > 4_000_000) return null
            runCatching { JSONObject(text) }.getOrNull()
        } catch (_: Exception) {
            null
        }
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
    fun shutdown() {
        runCatching { addonPool.shutdownNow() }
        store.close()
        stop()
    }

    companion object {
        const val DEFAULT_PORT = 4174

        fun tokenFor(context: Context): String {
            val prefs = context.getSharedPreferences("savano_local_auth", Context.MODE_PRIVATE)
            val existing = prefs.getString("token", null)
            if (!existing.isNullOrBlank()) return existing
            val bytes = ByteArray(24)
            SecureRandom().nextBytes(bytes)
            val created = bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }
            prefs.edit().putString("token", created).apply()
            return created
        }
        private const val CINEMETA_BASE = "https://v3-cinemeta.strem.io"
        private const val BROWSER_UA =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
        private const val MAX_ARTWORK_ENTRIES = 64
        private const val MAX_ARTWORK_BYTES = 4 * 1024 * 1024
        private const val MAX_ARTWORK_TOTAL = 64L * 1024 * 1024
    }
}
