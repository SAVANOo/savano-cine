package com.savanocine.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * On-device persistence for the autonomous ("modo local") Android mode.
 * Deliberately small: profiles, installed addons and playback progress only.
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
        seedDefaultProfile(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Additive-only schema: no destructive migrations.
    }

    private fun seedDefaultProfile(db: SQLiteDatabase) {
        val values = ContentValues().apply {
            put("id", DEFAULT_PROFILE_ID)
            put("name", "Eu")
            put("avatar_key", "savino")
            put("is_admin", 1)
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
            "SELECT id, name, avatar_key, is_admin FROM profiles ORDER BY created_at",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("id", cursor.getString(0))
                        .put("name", cursor.getString(1))
                        .put("avatarKey", cursor.getString(2))
                        .put("isAdmin", cursor.getInt(3) == 1)
                        .put("watchedCount", 0)
                        .put("tourCompleted", true)
                )
            }
        }
        return rows
    }

    fun createProfile(name: String, avatarKey: String): JSONObject {
        val id = "profile-" + UUID.randomUUID().toString().take(8)
        val cleanName = name.trim().ifEmpty { "Perfil" }.take(40)
        val values = ContentValues().apply {
            put("id", id)
            put("name", cleanName)
            put("avatar_key", avatarKey.ifBlank { "savino" })
            put("is_admin", 0)
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("profiles", null, values, SQLiteDatabase.CONFLICT_REPLACE)
        return JSONObject()
            .put("id", id)
            .put("name", cleanName)
            .put("avatarKey", avatarKey.ifBlank { "savino" })
            .put("isAdmin", false)
    }

    fun updateProfile(id: String, name: String?, avatarKey: String?): Boolean {
        val values = ContentValues()
        name?.trim()?.takeIf { it.isNotEmpty() }?.let { values.put("name", it.take(40)) }
        avatarKey?.takeIf { it.isNotBlank() }?.let { values.put("avatar_key", it) }
        if (values.size() == 0) return false
        return writableDatabase.update("profiles", values, "id = ?", arrayOf(id)) > 0
    }

    fun deleteProfile(id: String): Boolean {
        val remaining = readableDatabase.rawQuery("SELECT COUNT(*) FROM profiles", null).use { cursor ->
            if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
        if (remaining <= 1) return false
        writableDatabase.delete("progress", "profile_id = ?", arrayOf(id))
        return writableDatabase.delete("profiles", "id = ?", arrayOf(id)) > 0
    }

    // --- Addons -----------------------------------------------------------

    fun listAddons(): JSONArray {
        val rows = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, name, manifest_url, version, manifest_json, enabled FROM addons ORDER BY installed_at",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val manifest = runCatching { JSONObject(cursor.getString(4)) }.getOrElse { JSONObject() }
                rows.put(
                    JSONObject()
                        .put("id", cursor.getString(0))
                        .put("name", cursor.getString(1))
                        .put("manifestUrl", cursor.getString(2))
                        .put("version", cursor.getString(3) ?: "")
                        .put("enabled", cursor.getInt(5) == 1)
                        .put("types", manifest.optJSONArray("types") ?: JSONArray())
                        .put("catalogs", manifest.optJSONArray("catalogs") ?: JSONArray())
                        .put("resources", manifest.opt("resources") ?: JSONArray())
                )
            }
        }
        return rows
    }

    fun findAddon(id: String): JSONObject? {
        readableDatabase.rawQuery(
            "SELECT id, name, manifest_url, manifest_json FROM addons WHERE id = ?",
            arrayOf(id)
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return JSONObject()
                .put("id", cursor.getString(0))
                .put("name", cursor.getString(1))
                .put("manifestUrl", cursor.getString(2))
                .put("manifest", runCatching { JSONObject(cursor.getString(3)) }.getOrElse { JSONObject() })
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
        val values = ContentValues().apply {
            put("id", id)
            put("name", name)
            put("manifest_url", manifestUrl)
            put("version", version)
            put("manifest_json", manifestJson)
            put("enabled", 1)
            put("installed_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("addons", null, values, SQLiteDatabase.CONFLICT_REPLACE)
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

    fun saveProgress(
        profileId: String,
        mediaKey: String,
        title: String,
        poster: String?,
        positionSec: Double,
        durationSec: Double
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

    fun deleteProgress(profileId: String, mediaKey: String): Boolean =
        writableDatabase.delete("progress", "profile_id = ? AND media_key = ?", arrayOf(profileId, mediaKey)) > 0

    companion object {
        private const val DB_NAME = "savano_local.db"
        private const val DB_VERSION = 1
        const val DEFAULT_PROFILE_ID = "profile-local"
    }
}
