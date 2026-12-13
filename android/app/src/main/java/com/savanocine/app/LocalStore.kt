package com.savanocine.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * On-device persistence for the autonomous ("modo local") Android mode.
 * Profiles (with hashed passcodes), addons, progress, watchlist, ratings and telemetry.
 */
class LocalStore(context: Context) : SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE profiles (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              avatar_key TEXT NOT NULL DEFAULT 'savino',
              is_admin INTEGER NOT NULL DEFAULT 0,
              is_kids INTEGER NOT NULL DEFAULT 0,
              passcode_hash TEXT,
              passcode_salt TEXT,
              tour_completed INTEGER NOT NULL DEFAULT 1,
              created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE addons (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              manifest_url TEXT NOT NULL,
              version TEXT,
              manifest_json TEXT NOT NULL,
              enabled INTEGER NOT NULL DEFAULT 1,
              language_tag TEXT NOT NULL DEFAULT 'auto',
              installed_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE progress (
              profile_id TEXT NOT NULL,
              media_key TEXT NOT NULL,
              title TEXT NOT NULL DEFAULT '',
              poster TEXT,
              position_sec REAL NOT NULL DEFAULT 0,
              duration_sec REAL NOT NULL DEFAULT 0,
              updated_at INTEGER NOT NULL,
              PRIMARY KEY (profile_id, media_key)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE watchlist (
              profile_id TEXT NOT NULL,
              target_type TEXT NOT NULL,
              target_id TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              PRIMARY KEY (profile_id, target_id)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE ratings (
              profile_id TEXT NOT NULL,
              media_key TEXT NOT NULL,
              score REAL NOT NULL DEFAULT 0,
              review TEXT,
              updated_at INTEGER NOT NULL,
              PRIMARY KEY (profile_id, media_key)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE telemetry_events (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id TEXT,
              session_id TEXT NOT NULL,
              profile_id TEXT,
              ts TEXT NOT NULL,
              category TEXT NOT NULL,
              name TEXT NOT NULL,
              flow_id TEXT,
              flow_name TEXT,
              status TEXT,
              duration_ms REAL,
              target_id TEXT,
              view TEXT,
              rapid_count INTEGER NOT NULL DEFAULT 1,
              meta_json TEXT
            )
            """.trimIndent()
        )
        seedDefaultProfile(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Additive-only migrations from v1 to v2 (profiles enhanced + local parity tables).
        if (oldVersion < 2) {
            runCatching { db.execSQL("ALTER TABLE profiles ADD COLUMN is_kids INTEGER NOT NULL DEFAULT 0") }
            runCatching { db.execSQL("ALTER TABLE profiles ADD COLUMN passcode_hash TEXT") }
            runCatching { db.execSQL("ALTER TABLE profiles ADD COLUMN passcode_salt TEXT") }
            runCatching { db.execSQL("ALTER TABLE profiles ADD COLUMN tour_completed INTEGER NOT NULL DEFAULT 1") }
            runCatching { db.execSQL("ALTER TABLE addons ADD COLUMN language_tag TEXT NOT NULL DEFAULT 'auto'") }
            db.execSQL(
                """
                CREATE TABLE IF NOT EXISTS watchlist (
                  profile_id TEXT NOT NULL,
                  target_type TEXT NOT NULL,
                  target_id TEXT NOT NULL,
                  created_at INTEGER NOT NULL,
                  PRIMARY KEY (profile_id, target_id)
                )
                """.trimIndent()
            )
            db.execSQL(
                """
                CREATE TABLE IF NOT EXISTS ratings (
                  profile_id TEXT NOT NULL,
                  media_key TEXT NOT NULL,
                  score REAL NOT NULL DEFAULT 0,
                  review TEXT,
                  updated_at INTEGER NOT NULL,
                  PRIMARY KEY (profile_id, media_key)
                )
                """.trimIndent()
            )
            db.execSQL(
                """
                CREATE TABLE IF NOT EXISTS telemetry_events (
                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                  event_id TEXT,
                  session_id TEXT NOT NULL,
                  profile_id TEXT,
                  ts TEXT NOT NULL,
                  category TEXT NOT NULL,
                  name TEXT NOT NULL,
                  flow_id TEXT,
                  flow_name TEXT,
                  status TEXT,
                  duration_ms REAL,
                  target_id TEXT,
                  view TEXT,
                  rapid_count INTEGER NOT NULL DEFAULT 1,
                  meta_json TEXT
                )
                """.trimIndent()
            )
        }
    }

    private fun seedDefaultProfile(db: SQLiteDatabase) {
        val values = ContentValues().apply {
            put("id", DEFAULT_PROFILE_ID)
            put("name", "Eu")
            put("avatar_key", "savino")
            put("is_admin", 1)
            put("is_kids", 0)
            put("tour_completed", 1)
            put("created_at", System.currentTimeMillis())
        }
        db.insertWithOnConflict("profiles", null, values, SQLiteDatabase.CONFLICT_IGNORE)
    }

    fun ensureSeedProfile() {
        val db = writableDatabase
        val exists = db.rawQuery("SELECT 1 FROM profiles LIMIT 1", null).use { it.moveToFirst() }
        if (!exists) seedDefaultProfile(db)
    }

    // --- Profiles ---------------------------------------------------------

    fun listProfiles(): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            """
            SELECT p.id, p.name, p.avatar_key, p.is_admin, p.is_kids,
              (p.passcode_hash IS NOT NULL AND p.passcode_hash != '') AS has_password,
              (SELECT COUNT(*) FROM progress wp WHERE wp.profile_id = p.id AND wp.position_sec > 0) AS watched_count
            FROM profiles p ORDER BY created_at
            """.trimIndent(),
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("id", cursor.getString(0))
                        .put("name", cursor.getString(1))
                        .put("avatarKey", cursor.getString(2))
                        .put("isAdmin", cursor.getInt(3) == 1)
                        .put("isKids", cursor.getInt(4) == 1)
                        .put("hasPassword", cursor.getInt(5) == 1)
                        .put("watchedCount", cursor.getInt(6))
                        .put("tourCompleted", true)
                )
            }
        }
        return rows
    }

    fun findProfile(id: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT id, name, avatar_key, is_admin, is_kids, passcode_hash, passcode_salt FROM profiles WHERE id = ?",
            arrayOf(id)
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return JSONObject()
                .put("id", cursor.getString(0))
                .put("name", cursor.getString(1))
                .put("avatarKey", cursor.getString(2))
                .put("isAdmin", cursor.getInt(3) == 1)
                .put("isKids", cursor.getInt(4) == 1)
                .put("passcodeHash", cursor.getString(5) ?: JSONObject.NULL)
                .put("passcodeSalt", cursor.getString(6) ?: JSONObject.NULL)
        }
    }

    fun createProfile(
        name: String,
        avatarKey: String,
        isKids: Boolean = false,
        password: String? = null,
    ): JSONObject {
        val id = "profile-" + UUID.randomUUID().toString().take(8)
        val cleanName = name.trim().ifEmpty { "Perfil" }.take(40)
        val cleanPassword = password?.trim().orEmpty()
        val salt = if (cleanPassword.isNotEmpty()) randomSalt() else null
        val hash = salt?.let { hashPassword(cleanPassword, it) }
        val values = ContentValues().apply {
            put("id", id)
            put("name", cleanName)
            put("avatar_key", avatarKey.ifBlank { "savino" })
            put("is_admin", 0)
            put("is_kids", if (isKids) 1 else 0)
            put("passcode_hash", hash)
            put("passcode_salt", salt)
            put("tour_completed", 1)
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("profiles", null, values, SQLiteDatabase.CONFLICT_REPLACE)
        return JSONObject()
            .put("id", id)
            .put("name", cleanName)
            .put("avatarKey", avatarKey.ifBlank { "savino" })
            .put("isAdmin", false)
            .put("isKids", isKids)
            .put("hasPassword", hash != null)
    }

    fun updateProfile(
        id: String,
        name: String?,
        avatarKey: String?,
        isKids: Boolean? = null,
        password: String? = null,
        clearPassword: Boolean = false,
    ): Boolean {
        val values = ContentValues()
        name?.trim()?.takeIf { it.isNotEmpty() }?.let { values.put("name", it.take(40)) }
        avatarKey?.takeIf { it.isNotBlank() }?.let { values.put("avatar_key", it) }
        isKids?.let { values.put("is_kids", if (it) 1 else 0) }
        if (clearPassword) {
            values.putNull("passcode_hash")
            values.putNull("passcode_salt")
        } else if (!password.isNullOrBlank()) {
            val salt = randomSalt()
            values.put("passcode_hash", hashPassword(password.trim(), salt))
            values.put("passcode_salt", salt)
        }
        if (values.size() == 0) return false
        return writableDatabase.update("profiles", values, "id = ?", arrayOf(id)) > 0
    }

    fun verifyProfilePassword(id: String, password: String): Boolean {
        val row = findProfile(id) ?: return false
        val hash = if (row.isNull("passcodeHash")) "" else row.optString("passcodeHash", "")
        val salt = if (row.isNull("passcodeSalt")) "" else row.optString("passcodeSalt", "")
        if (hash.isBlank()) return true
        if (salt.isBlank()) return false
        val candidate = hashPassword(password.trim(), salt)
        return MessageDigest.isEqual(candidate.toByteArray(), hash.toByteArray())
    }

    fun profileHasPassword(id: String): Boolean {
        val row = findProfile(id) ?: return false
        return !row.isNull("passcodeHash") && row.optString("passcodeHash", "").isNotBlank()
    }

    fun deleteProfile(id: String): Boolean {
        val target = findProfile(id) ?: return false
        if (target.optBoolean("isAdmin", false)) return false
        val remaining = readableDatabase.rawQuery("SELECT COUNT(*) FROM profiles", null).use { cursor ->
            if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
        if (remaining <= 1) return false
        writableDatabase.delete("progress", "profile_id = ?", arrayOf(id))
        writableDatabase.delete("watchlist", "profile_id = ?", arrayOf(id))
        writableDatabase.delete("ratings", "profile_id = ?", arrayOf(id))
        return writableDatabase.delete("profiles", "id = ?", arrayOf(id)) > 0
    }

    // --- Addons -----------------------------------------------------------

    fun listAddons(): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, name, manifest_url, version, manifest_json, enabled, language_tag FROM addons ORDER BY installed_at",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val manifest = runCatching { JSONObject(cursor.getString(4)) }.getOrElse { JSONObject() }
                val languageTag = cursor.getString(6) ?: "auto"
                rows.put(
                    JSONObject()
                        .put("id", cursor.getString(0))
                        .put("name", cursor.getString(1))
                        .put("manifestUrl", cursor.getString(2))
                        .put("version", cursor.getString(3) ?: "")
                        .put("enabled", cursor.getInt(5) == 1)
                        .put("languageTag", languageTag)
                        .put("resolvedLanguage", resolveLanguage(languageTag, manifest))
                        .put("types", safeArray(manifest.opt("types")))
                        .put("catalogs", safeArray(manifest.opt("catalogs")))
                        .put("resources", safeArray(manifest.opt("resources")))
                        .put("configRequired", manifest.optBoolean("configurationRequired", false))
                        .put("description", manifest.optString("description"))
                )
            }
        }
        return rows
    }

    fun findAddon(id: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT id, name, manifest_url, version, manifest_json FROM addons WHERE id = ?",
            arrayOf(id)
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return JSONObject()
                .put("id", cursor.getString(0))
                .put("name", cursor.getString(1))
                .put("manifestUrl", cursor.getString(2))
                .put("version", cursor.getString(3) ?: "")
                .put("manifest", runCatching { JSONObject(cursor.getString(4)) }.getOrElse { JSONObject() })
        }
    }

    fun addonByManifestUrl(manifestUrl: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT id FROM addons WHERE manifest_url = ? LIMIT 1",
            arrayOf(manifestUrl)
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return findAddon(cursor.getString(0))
        }
    }

    fun saveAddon(id: String, name: String, manifestUrl: String, version: String, manifestJson: String) {
        writableDatabase.execSQL(
            """
            INSERT INTO addons (id, name, manifest_url, version, manifest_json, enabled, language_tag, installed_at)
            VALUES (?, ?, ?, ?, ?, 1, 'auto', ?)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name,
              manifest_url = excluded.manifest_url,
              version = excluded.version,
              manifest_json = excluded.manifest_json
            """.trimIndent(),
            arrayOf(id, name, manifestUrl, version, manifestJson, System.currentTimeMillis())
        )
    }

    fun setAddonEnabled(id: String, enabled: Boolean): Boolean {
        val values = ContentValues().apply { put("enabled", if (enabled) 1 else 0) }
        return writableDatabase.update("addons", values, "id = ?", arrayOf(id)) > 0
    }

    fun setAddonLanguage(id: String, languageTag: String): Boolean {
        val allowed = setOf("auto", "pt-br", "en", "es", "multi")
        if (languageTag !in allowed) return false
        val values = ContentValues().apply { put("language_tag", languageTag) }
        return writableDatabase.update("addons", values, "id = ?", arrayOf(id)) > 0
    }

    fun deleteAddon(id: String): Boolean = writableDatabase.delete("addons", "id = ?", arrayOf(id)) > 0

    // --- Progress ---------------------------------------------------------

    fun listProgress(profileId: String): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            """
            SELECT media_key, title, poster, position_sec, duration_sec, updated_at
            FROM progress WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 200
            """.trimIndent(),
            arrayOf(profileId)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("mediaKey", cursor.getString(0))
                        .put("title", cursor.getString(1))
                        .put("poster", cursor.getString(2))
                        .put("positionSec", cursor.getDouble(3))
                        .put("durationSec", cursor.getDouble(4))
                        .put("updatedAt", cursor.getLong(5))
                )
            }
        }
        return rows
    }

    fun progressFor(profileId: String, mediaKey: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT position_sec, duration_sec FROM progress WHERE profile_id = ? AND media_key = ?",
            arrayOf(profileId, mediaKey)
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return JSONObject()
                .put("positionSec", cursor.getDouble(0))
                .put("durationSec", cursor.getDouble(1))
        }
    }

    fun saveProgress(
        profileId: String,
        mediaKey: String,
        title: String,
        poster: String?,
        positionSec: Double,
        durationSec: Double,
    ) {
        val values = ContentValues().apply {
            put("profile_id", profileId)
            put("media_key", mediaKey)
            put("title", title)
            put("poster", poster)
            put("position_sec", positionSec)
            put("duration_sec", durationSec)
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("progress", null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun markSeasonWatched(profileId: String, mediaIds: List<String>, watched: Boolean): Int {
        var changed = 0
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (mediaKey in mediaIds) {
                val existing = progressFor(profileId, mediaKey)
                val duration = existing?.optDouble("durationSec", 0.0) ?: 0.0
                val values = ContentValues().apply {
                    put("profile_id", profileId)
                    put("media_key", mediaKey)
                    put("title", existing?.optString("title") ?: "")
                    put("position_sec", if (watched && duration > 0) duration else 0.0)
                    put("duration_sec", duration)
                    put("updated_at", System.currentTimeMillis())
                }
                db.insertWithOnConflict("progress", null, values, SQLiteDatabase.CONFLICT_REPLACE)
                changed += 1
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return changed
    }

    fun deleteProgress(profileId: String, mediaKey: String): Boolean =
        writableDatabase.delete("progress", "profile_id = ? AND media_key = ?", arrayOf(profileId, mediaKey)) > 0

    // --- Watchlist & ratings ---------------------------------------------

    fun listWatchlist(profileId: String): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            "SELECT target_type, target_id, created_at FROM watchlist WHERE profile_id = ? ORDER BY created_at DESC",
            arrayOf(profileId)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("targetType", cursor.getString(0))
                        .put("targetId", cursor.getString(1))
                        .put("createdAt", cursor.getLong(2))
                )
            }
        }
        return rows
    }

    fun toggleWatchlist(profileId: String, targetType: String, targetId: String): Boolean {
        val existing = readableDatabase.rawQuery(
            "SELECT 1 FROM watchlist WHERE profile_id = ? AND target_id = ?",
            arrayOf(profileId, targetId)
        ).use { it.moveToFirst() }
        return if (existing) {
            writableDatabase.delete("watchlist", "profile_id = ? AND target_id = ?", arrayOf(profileId, targetId))
            false
        } else {
            val values = ContentValues().apply {
                put("profile_id", profileId)
                put("target_type", targetType)
                put("target_id", targetId)
                put("created_at", System.currentTimeMillis())
            }
            writableDatabase.insertWithOnConflict("watchlist", null, values, SQLiteDatabase.CONFLICT_REPLACE)
            true
        }
    }

    fun listRatings(profileId: String): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            "SELECT media_key, score, review, updated_at FROM ratings WHERE profile_id = ?",
            arrayOf(profileId)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("mediaKey", cursor.getString(0))
                        .put("score", cursor.getDouble(1))
                        .put("review", cursor.getString(2))
                        .put("updatedAt", cursor.getLong(3))
                )
            }
        }
        return rows
    }

    fun saveRating(profileId: String, mediaKey: String, score: Double, review: String?) {
        val values = ContentValues().apply {
            put("profile_id", profileId)
            put("media_key", mediaKey)
            put("score", score)
            put("review", review)
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("ratings", null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    // --- Telemetry --------------------------------------------------------

    fun appendTelemetry(events: JSONArray): Int {
        if (events.length() == 0) return 0
        var count = 0
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (index in 0 until events.length()) {
                val item = events.optJSONObject(index) ?: continue
                val values = ContentValues().apply {
                    put("event_id", item.optString("eventId").take(80))
                    put("session_id", item.optString("sessionId", "unknown").take(80))
                    put("profile_id", item.optString("profileId").takeIf { it.isNotBlank() })
                    put("ts", item.optString("ts", isoNow()).take(40))
                    put("category", item.optString("category", "interaction").take(32))
                    put("name", item.optString("name", "unknown").take(80))
                    put("flow_id", item.optString("flowId").takeIf { it.isNotBlank() })
                    put("flow_name", item.optString("flowName").takeIf { it.isNotBlank() })
                    put("status", item.optString("status").takeIf { it.isNotBlank() })
                    put("duration_ms", if (item.has("durationMs")) item.optDouble("durationMs", 0.0) else null)
                    put("target_id", item.optString("targetId").takeIf { it.isNotBlank() }?.take(120))
                    put("view", item.optString("view").takeIf { it.isNotBlank() }?.take(120))
                    put("rapid_count", item.optInt("rapidCount", 1).coerceIn(1, 99))
                    put("meta_json", item.optJSONObject("meta")?.toString()?.take(2000))
                }
                db.insert("telemetry_events", null, values)
                count += 1
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return count
    }

    fun listTelemetry(limit: Int = 80, category: String? = null): JSONArray {
        val rows = JSONArray()
        val safeLimit = limit.coerceIn(1, 500)
        val args = if (category.isNullOrBlank() || category == "all") emptyArray() else arrayOf(category)
        val where = if (args.isEmpty()) "" else "WHERE category = ?"
        readableDatabase.rawQuery(
            "SELECT id, session_id, profile_id, ts, category, name, status, duration_ms, target_id, view, rapid_count FROM telemetry_events $where ORDER BY id DESC LIMIT $safeLimit",
            args
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("id", cursor.getLong(0))
                        .put("sessionId", cursor.getString(1))
                        .put("profileId", cursor.getString(2) ?: JSONObject.NULL)
                        .put("ts", cursor.getString(3))
                        .put("category", cursor.getString(4))
                        .put("name", cursor.getString(5))
                        .put("status", cursor.getString(6) ?: JSONObject.NULL)
                        .put("durationMs", if (cursor.isNull(7)) JSONObject.NULL else cursor.getDouble(7))
                        .put("targetId", cursor.getString(8) ?: JSONObject.NULL)
                        .put("view", cursor.getString(9) ?: JSONObject.NULL)
                        .put("rapidCount", cursor.getInt(10))
                )
            }
        }
        return rows
    }

    fun telemetrySummary(hours: Int): JSONObject {
        val safeHours = hours.coerceIn(1, 168)
        val total = readableDatabase.rawQuery(
            "SELECT COUNT(*), COUNT(DISTINCT session_id) FROM telemetry_events",
            null
        ).use { if (it.moveToFirst()) it.getInt(0) to it.getInt(1) else 0 to 0 }
        return JSONObject()
            .put("windowHours", safeHours)
            .put("totalEvents", total.first)
            .put("uniqueSessions", total.second)
            .put("flows", JSONArray())
            .put("interactions", JSONArray())
            .put("navigation", JSONArray())
            .put("slowApis", JSONArray())
            .put("player", JSONObject())
    }

    fun clearTelemetry(): Int = writableDatabase.delete("telemetry_events", null, null)

    private fun isoNow(): String {
        val format = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        format.timeZone = TimeZone.getTimeZone("UTC")
        return format.format(java.util.Date())
    }

    // --- Helpers ----------------------------------------------------------

    private fun randomSalt(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }

    private fun hashPassword(password: String, saltHex: String): String {
        val salt = saltHex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        val spec = PBEKeySpec(password.toCharArray(), salt, 120_000, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val hash = factory.generateSecret(spec).encoded
        return hash.joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }

    private fun safeArray(value: Any?): JSONArray = when (value) {
        is JSONArray -> value
        is Collection<*> -> JSONArray(value)
        else -> JSONArray()
    }

    private fun resolveLanguage(languageTag: String, manifest: JSONObject): String {
        if (languageTag != "auto") return languageTag
        val name = "${manifest.optString("name")} ${manifest.optString("description")}".lowercase()
        return when {
            name.contains("pt-br") || name.contains("brasil") || name.contains("dublado") || name.contains("fenix") -> "pt-br"
            name.contains("espan") || name.contains("latino") -> "es"
            name.contains("anime") || name.contains("kitsu") -> "multi"
            else -> "multi"
        }
    }

    companion object {
        private const val DB_NAME = "savano_local.db"
        private const val DB_VERSION = 2
        const val DEFAULT_PROFILE_ID = "profile-local"
    }
}
