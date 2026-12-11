/**
 * Stremio-compatible Addon protocol client and SQLite persistence.
 * Supports manifest.json installation, catalog browsing, meta lookup,
 * and stream/subtitle resolution over HTTP/HTTPS without modifying local files.
 */

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._:-]+$/
const ADDON_RESPONSE_CACHE = new Map()
const ADDON_CACHE_TTL_MS = 5 * 60_000
const ADDON_HEALTH = new Map()
const CIRCUIT_COOLDOWN_MS = 60_000
const RATE_LIMIT_COOLDOWN_MS = 20_000
const VALID_LANGUAGE_TAGS = new Set(['auto', 'pt-br', 'en', 'es', 'multi'])
const ADDON_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SPAM_STREAM_RE =
  /\b(?:livepix|apoie o canal|doa[cç][aã]o|servidor discord|entre no servidor|acesso s[oó] para membros|requer autentica[cç][aã]o|n[aã]o autenticado)\b/i

function recordAddonOutcome(addonId, ok, elapsedMs, { rateLimited = false } = {}) {
  const prev = ADDON_HEALTH.get(addonId) || { okCount: 0, failCount: 0, consecutiveFails: 0, avgMs: 0, cooldownUntil: 0 }
  const total = prev.okCount + prev.failCount
  const avgMs = total === 0 ? Math.round(elapsedMs) : Math.round((prev.avgMs * total + elapsedMs) / (total + 1))
  if (rateLimited) {
    ADDON_HEALTH.set(addonId, {
      ...prev,
      avgMs,
      cooldownUntil: Date.now() + RATE_LIMIT_COOLDOWN_MS,
    })
    return
  }
  const consecutiveFails = ok ? 0 : prev.consecutiveFails + 1
  const cooldownUntil = !ok && consecutiveFails >= 2 ? Date.now() + CIRCUIT_COOLDOWN_MS : ok ? 0 : prev.cooldownUntil
  ADDON_HEALTH.set(addonId, {
    okCount: prev.okCount + (ok ? 1 : 0),
    failCount: prev.failCount + (ok ? 0 : 1),
    consecutiveFails,
    avgMs,
    cooldownUntil,
  })
}

function isAddonInCooldown(addonId) {
  const entry = ADDON_HEALTH.get(addonId)
  return Boolean(entry && entry.cooldownUntil > Date.now())
}

function getAddonHealthSummary(addonId) {
  const entry = ADDON_HEALTH.get(addonId)
  if (!entry) return { status: 'unknown', avgMs: 0, failCount: 0 }
  const status =
    entry.cooldownUntil > Date.now() || entry.consecutiveFails >= 2
      ? 'degraded'
      : entry.avgMs > 2500
        ? 'slow'
        : 'healthy'
  return { status, avgMs: entry.avgMs, failCount: entry.failCount }
}

function getCachedAddonResponse(key) {
  const entry = ADDON_RESPONSE_CACHE.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > ADDON_CACHE_TTL_MS) {
    ADDON_RESPONSE_CACHE.delete(key)
    return null
  }
  return entry.value
}

function setCachedAddonResponse(key, value) {
  if (ADDON_RESPONSE_CACHE.size > 150) {
    const oldestKey = ADDON_RESPONSE_CACHE.keys().next().value
    if (oldestKey) ADDON_RESPONSE_CACHE.delete(oldestKey)
  }
  ADDON_RESPONSE_CACHE.set(key, { at: Date.now(), value })
}

export function ensureStremioAddonsTable(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS stremio_addons (
      id TEXT PRIMARY KEY,
      manifest_url TEXT NOT NULL UNIQUE,
      base_url TEXT NOT NULL,
      name TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0.0',
      description TEXT NOT NULL DEFAULT '',
      logo TEXT,
      types_json TEXT NOT NULL DEFAULT '[]',
      resources_json TEXT NOT NULL DEFAULT '[]',
      catalogs_json TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      language_tag TEXT NOT NULL DEFAULT 'auto',
      config_required INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS stremio_meta_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stremio_title_cache (
      cache_key TEXT PRIMARY KEY,
      pt_title TEXT NOT NULL,
      original_title TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `)
  try {
    database.exec("ALTER TABLE stremio_addons ADD COLUMN language_tag TEXT NOT NULL DEFAULT 'auto'")
  } catch {
    // column already exists
  }
  try {
    database.exec('ALTER TABLE stremio_addons ADD COLUMN config_required INTEGER NOT NULL DEFAULT 0')
  } catch {
    // column already exists
  }
}

export function inferAddonLanguageProfile({ id = '', name = '', description = '', manifestUrl = '' }) {
  const text = `${id} ${name} ${description} ${manifestUrl}`.toLowerCase()
  if (
    /brazuca|brazil|brasil|mico-?le|fenix|iracema|betor|zintv|redecana|radio-?br|legendasbr|king.?cine|kydra|fastcine|bestcine|br-anime|dublado|pt-?br|sessaofechada|cinetorrent|froststream/.test(
      text,
    )
  ) {
    return 'pt-br'
  }
  if (/peerflix|castellano|espanol|spanish|latino/.test(text)) {
    return 'es'
  }
  if (/archive\.org|thepiratebay/.test(text)) {
    return 'en'
  }
  return 'multi'
}

function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (h === '0.0.0.0' || h.endsWith('.local')) return true
  if (/^10\.|^192\.168\.|^169\.254\./.test(h)) return true
  const m172 = h.match(/^172\.(\d+)\./)
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true
  return /^(fc|fd|fe80)/i.test(h)
}

export function normalizeManifestUrl(rawUrl) {
  let trimmed = String(rawUrl || '').trim()
  if (/^stremio:\/\//i.test(trimmed)) {
    trimmed = trimmed.replace(/^stremio:\/\//i, 'https://')
  }
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('URL do manifest inválida.')
  }
  const directAddonParam = parsed.searchParams.get('addon')
  if (directAddonParam) {
    return normalizeManifestUrl(decodeURIComponent(directAddonParam))
  }
  if (parsed.hash && parsed.hash.includes('addon=')) {
    const hashQuery = parsed.hash.split('?')[1] || ''
    const hashParams = new URLSearchParams(hashQuery)
    const hashAddon = hashParams.get('addon')
    if (hashAddon) {
      return normalizeManifestUrl(decodeURIComponent(hashAddon))
    }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Apenas URLs HTTP ou HTTPS são permitidas para addons Stremio.')
  }
  if (isPrivateHost(parsed.hostname)) {
    throw new Error('Endereços locais ou privados não são permitidos para addons Stremio.')
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '')
  const manifestPath = cleanPath.endsWith('/manifest.json') ? cleanPath : `${cleanPath}/manifest.json`
  parsed.pathname = manifestPath
  parsed.search = ''
  parsed.hash = ''
  const manifestUrl = parsed.toString()
  const baseUrl = manifestUrl.replace(/\/manifest\.json$/, '')
  return { manifestUrl, baseUrl }
}

function normalizeResources(resources) {
  if (!Array.isArray(resources)) return []
  return resources
    .map((entry) => (typeof entry === 'string' ? entry : entry?.name))
    .filter((entry) => typeof entry === 'string' && entry.length > 0)
}

function normalizeCatalogs(catalogs) {
  if (!Array.isArray(catalogs)) return []
  return catalogs
    .filter((entry) => entry && typeof entry.type === 'string' && typeof entry.id === 'string')
    .map((entry) => ({
      type: entry.type,
      id: entry.id,
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : `${entry.type} (${entry.id})`,
    }))
}

function serializeAddonRow(row) {
  if (!row) return null
  const languageTag = VALID_LANGUAGE_TAGS.has(row.language_tag) ? row.language_tag : 'auto'
  const resolvedLanguage =
    languageTag !== 'auto'
      ? languageTag
      : inferAddonLanguageProfile({
          id: row.id,
          name: row.name,
          description: row.description,
          manifestUrl: row.manifest_url,
        })
  return {
    id: row.id,
    manifestUrl: row.manifest_url,
    baseUrl: row.base_url,
    name: row.name,
    version: row.version || '1.0.0',
    description: row.description || '',
    logo: row.logo || null,
    types: JSON.parse(row.types_json || '[]'),
    resources: JSON.parse(row.resources_json || '[]'),
    catalogs: JSON.parse(row.catalogs_json || '[]'),
    enabled: Boolean(row.enabled),
    languageTag,
    resolvedLanguage,
    configRequired: Boolean(row.config_required),
    health: getAddonHealthSummary(row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listStremioAddons(database) {
  ensureStremioAddonsTable(database)
  const rows = database.prepare('SELECT * FROM stremio_addons ORDER BY created_at DESC, name ASC').all()
  return rows.map(serializeAddonRow)
}

export async function installStremioAddon(database, rawUrl) {
  ensureStremioAddonsTable(database)
  const { manifestUrl, baseUrl } = normalizeManifestUrl(rawUrl)
  let response
  try {
    response = await fetch(manifestUrl, {
      headers: { Accept: 'application/json', 'User-Agent': ADDON_USER_AGENT },
      signal: AbortSignal.timeout(9000),
    })
  } catch (err) {
    const code = err?.cause?.code || err?.name || 'NETWORK_ERROR'
    throw new Error(`Não foi possível alcançar o servidor do addon (${code}). Verifique se o endereço está online.`)
  }
  if (!response.ok) {
    throw new Error(`Servidor do addon respondeu HTTP ${response.status} em ${manifestUrl}.`)
  }
  const rawText = await response.text()
  if (rawText.trimStart().startsWith('<')) {
    throw new Error('O link retornou uma página HTML em vez de um manifest.json válido do Stremio.')
  }
  let manifest = null
  try {
    manifest = JSON.parse(rawText)
  } catch {
    manifest = null
  }
  if (!manifest || typeof manifest.id !== 'string' || typeof manifest.name !== 'string') {
    throw new Error('Manifest Stremio inválido: campos id e name são obrigatórios.')
  }

  const addonId = manifest.id.trim()
  const types = Array.isArray(manifest.types) ? manifest.types.filter((t) => typeof t === 'string') : []
  const resources = normalizeResources(manifest.resources)
  const catalogs = normalizeCatalogs(manifest.catalogs)
  const configRequired =
    manifest.behaviorHints?.configurationRequired ||
    (resources.length === 0 && manifest.behaviorHints?.configurable)
      ? 1
      : 0

  database.prepare(`
    INSERT INTO stremio_addons (
      id, manifest_url, base_url, name, version, description, logo,
      types_json, resources_json, catalogs_json, enabled, config_required, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      manifest_url = excluded.manifest_url,
      base_url = excluded.base_url,
      name = excluded.name,
      version = excluded.version,
      description = excluded.description,
      logo = excluded.logo,
      types_json = excluded.types_json,
      resources_json = excluded.resources_json,
      catalogs_json = excluded.catalogs_json,
      enabled = 1,
      config_required = excluded.config_required,
      updated_at = CURRENT_TIMESTAMP
  `).run(
    addonId,
    manifestUrl,
    baseUrl,
    manifest.name.trim(),
    String(manifest.version || '1.0.0'),
    String(manifest.description || ''),
    typeof manifest.logo === 'string' ? manifest.logo : null,
    JSON.stringify(types),
    JSON.stringify(resources),
    JSON.stringify(catalogs),
    configRequired,
  )

  return serializeAddonRow(database.prepare('SELECT * FROM stremio_addons WHERE id = ?').get(addonId))
}

export function updateStremioAddon(database, id, { enabled, languageTag } = {}) {
  ensureStremioAddonsTable(database)
  const existing = database.prepare('SELECT * FROM stremio_addons WHERE id = ?').get(id)
  if (!existing) return null
  const nextEnabled = typeof enabled === 'boolean' ? (enabled ? 1 : 0) : existing.enabled
  const nextLang =
    typeof languageTag === 'string' && VALID_LANGUAGE_TAGS.has(languageTag)
      ? languageTag
      : existing.language_tag || 'auto'
  database
    .prepare(`
      UPDATE stremio_addons
      SET enabled = ?, language_tag = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(nextEnabled, nextLang, id)
  return serializeAddonRow(database.prepare('SELECT * FROM stremio_addons WHERE id = ?').get(id))
}

export function setStremioAddonEnabled(database, id, enabled) {
  return updateStremioAddon(database, id, { enabled: Boolean(enabled) })
}

export function deleteStremioAddon(database, id) {
  ensureStremioAddonsTable(database)
  const result = database.prepare('DELETE FROM stremio_addons WHERE id = ?').run(id)
  return result.changes > 0
}

function assertSafeSegment(value, label) {
  if (!value || !SAFE_SEGMENT_RE.test(value)) {
    throw new Error(`${label} inválido.`)
  }
}

export async function fetchAddonCatalog(database, addonId, { type, catalogId, search, skip }) {
  ensureStremioAddonsTable(database)
  const addon = serializeAddonRow(database.prepare('SELECT * FROM stremio_addons WHERE id = ?').get(addonId))
  if (!addon) return null
  assertSafeSegment(type, 'Tipo de catálogo')
  assertSafeSegment(catalogId, 'ID do catálogo')

  const extraParts = []
  if (search?.trim()) extraParts.push(`search=${encodeURIComponent(search.trim())}`)
  if (Number.isInteger(skip) && skip > 0) extraParts.push(`skip=${skip}`)
  const extra = extraParts.length > 0 ? `/${extraParts.join('&')}` : ''
  const targetUrl = `${addon.baseUrl}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(catalogId)}${extra}.json`
  const cached = getCachedAddonResponse(`cat:${targetUrl}`)
  if (cached) return cached
  const response = await fetch(targetUrl, {
    headers: { Accept: 'application/json', 'User-Agent': ADDON_USER_AGENT },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    throw new Error(`Catálogo do addon respondeu HTTP ${response.status}.`)
  }
  const payload = await response.json()
  const rawMetas = Array.isArray(payload?.metas) ? payload.metas : []
  const promoMetaRe = /\b(?:livepix|apoie o canal|doa[cç][aã]o|no results? returned|error loading content|no content)\b/i
  const looseEpisodeRe = /\b(?:S\d{1,2}\s*E\d{1,2}|T\d{1,2}\s*E[P]?\d{1,2}|EP\.?\s*\d{1,3})\b/i
  const metas = rawMetas.filter((meta) => {
    const name = String(meta?.name || meta?.title || '').trim()
    const release = String(meta?.releaseInfo || '')
    if (!name || promoMetaRe.test(name)) return false
    if (/\b(?:at|vs\.?)\b/i.test(name) && /\d{4}-\d{2}-\d{2}/.test(release)) return false
    if (type === 'series' && !meta?.poster) return false
    if (type === 'series' && looseEpisodeRe.test(name)) return false
    return true
  })
  const result = {
    addonId: addon.id,
    addonName: addon.name,
    type,
    catalogId,
    metas: metas.slice(0, 60).map((meta) => ({
      id: String(meta.id || ''),
      type: String(meta.type || type),
      name: String(meta.name || meta.title || 'Sem título'),
      poster: typeof meta.poster === 'string' ? meta.poster : null,
      background: typeof meta.background === 'string' ? meta.background : null,
      description: typeof meta.description === 'string' ? meta.description : '',
      releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
      genres: Array.isArray(meta.genres) ? meta.genres.filter((g) => typeof g === 'string') : [],
    })),
  }
  if (type !== 'tv' && addon.resolvedLanguage !== 'pt-br') {
    result.metas = await localizeMetasTitlesToPtBr(database, result.metas)
  }
  setCachedAddonResponse(`cat:${targetUrl}`, result)
  return result
}

const ptBrMetaCache = new Map()
const ptBrTitleCache = new Map()
const ptToEnQueryCache = new Map()
const PT_TITLE_HINT_RE =
  /[ãõçáéíóúâêô]|\b(?:homem-aranha|vingadores|esqueceram|poderoso chef|de volta para|guerra civil|senhor dos an|cidade de deus|sem t[íi]tulo)\b/i
const TITLE_CACHE_TTL_MS = 30 * 24 * 60 * 60_000

async function translateTextChunk(text, { sl = 'auto', tl = 'pt', timeoutMs = 2500 } = {}) {
  const clean = String(text || '').trim()
  if (!clean) return ''
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(clean)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) return clean
  const data = await res.json().catch(() => null)
  if (!Array.isArray(data?.[0])) return clean
  return data[0].map((part) => (Array.isArray(part) ? String(part[0] || '') : '')).join('') || clean
}

export async function translatePtToEn(query) {
  const clean = String(query || '').trim()
  if (!clean) return ''
  const key = clean.toLowerCase()
  if (ptToEnQueryCache.has(key)) return ptToEnQueryCache.get(key)
  try {
    const translated = (await translateTextChunk(clean, { sl: 'pt', tl: 'en', timeoutMs: 2200 })).trim() || clean
    ptToEnQueryCache.set(key, translated)
    if (ptToEnQueryCache.size > 200) {
      const first = ptToEnQueryCache.keys().next().value
      if (first) ptToEnQueryCache.delete(first)
    }
    return translated
  } catch {
    return clean
  }
}

function readCachedTitle(database, cacheKey) {
  if (ptBrTitleCache.has(cacheKey)) return ptBrTitleCache.get(cacheKey)
  if (!database) return null
  try {
    const row = database
      .prepare('SELECT pt_title, updated_at FROM stremio_title_cache WHERE cache_key = ?')
      .get(cacheKey)
    if (row && Date.now() - Number(row.updated_at) < TITLE_CACHE_TTL_MS && row.pt_title) {
      ptBrTitleCache.set(cacheKey, row.pt_title)
      return row.pt_title
    }
  } catch {
    // ignore read error / missing table
  }
  return null
}

function writeCachedTitle(database, cacheKey, ptTitle, originalTitle) {
  ptBrTitleCache.set(cacheKey, ptTitle)
  if (ptBrTitleCache.size > 1500) {
    const first = ptBrTitleCache.keys().next().value
    if (first) ptBrTitleCache.delete(first)
  }
  if (!database) return
  try {
    database
      .prepare(`
        INSERT INTO stremio_title_cache (cache_key, pt_title, original_title, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          pt_title = excluded.pt_title,
          original_title = excluded.original_title,
          updated_at = excluded.updated_at
      `)
      .run(cacheKey, ptTitle, originalTitle, Date.now())
  } catch {
    // ignore write errors (e.g., readOnly DB)
  }
}

export async function localizeMetasTitlesToPtBr(database, metas, { skipIfAlreadyPt = false } = {}) {
  if (skipIfAlreadyPt || !Array.isArray(metas) || metas.length === 0) return metas || []
  const resolved = new Array(metas.length)
  const pending = []

  for (let i = 0; i < metas.length; i += 1) {
    const meta = metas[i]
    const rawName = String(meta?.name || '').trim()
    if (!rawName || !meta?.id || PT_TITLE_HINT_RE.test(rawName)) {
      resolved[i] = meta
      continue
    }
    const cacheKey = `${meta.type || 'movie'}:${meta.id}`
    const cached = readCachedTitle(database, cacheKey)
    if (cached) {
      resolved[i] = {
        ...meta,
        name: cached,
        originalName: cached !== rawName ? rawName : meta.originalName,
      }
      continue
    }
    if (pending.length < 40) {
      pending.push({ index: i, meta, cacheKey, rawName })
    } else {
      resolved[i] = meta
    }
  }

  if (pending.length > 0) {
    try {
      const SEP = '\n[[[SC_T]]]\n'
      const joined = pending.map((p) => p.rawName).join(SEP)
      const translated = await translateTextChunk(joined, { sl: 'en', tl: 'pt', timeoutMs: 3200 })
      let parts = translated.split(/\s*\[\[\[SC_T\]\]\]\s*/)
      if (parts.length !== pending.length) {
        const lineSplit = translated.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        if (lineSplit.length === pending.length) parts = lineSplit
      }
      if (parts.length === pending.length) {
        for (let j = 0; j < pending.length; j += 1) {
          const item = pending[j]
          const ptTitle = String(parts[j] || '').trim() || item.rawName
          writeCachedTitle(database, item.cacheKey, ptTitle, item.rawName)
          resolved[item.index] = {
            ...item.meta,
            name: ptTitle,
            originalName: ptTitle !== item.rawName ? item.rawName : item.meta.originalName,
          }
        }
      } else {
        for (const item of pending) resolved[item.index] = item.meta
      }
    } catch {
      for (const item of pending) resolved[item.index] = item.meta
    }
  }

  return resolved
}

async function localizeMetaToPtBr(metaObj, database = null) {
  if (!metaObj || !metaObj.id) return metaObj
  const cacheKey = `${metaObj.type}:${metaObj.id}`
  if (ptBrMetaCache.has(cacheKey)) return ptBrMetaCache.get(cacheKey)

  if (database) {
    try {
      const row = database
        .prepare('SELECT payload_json, updated_at FROM stremio_meta_cache WHERE cache_key = ?')
        .get(cacheKey)
      if (row && Date.now() - Number(row.updated_at) < 7 * 24 * 60 * 60_000) {
        const parsed = JSON.parse(row.payload_json)
        if (parsed && parsed.id) {
          ptBrMetaCache.set(cacheKey, parsed)
          return parsed
        }
      }
    } catch {
      // ignore SQLite cache miss/parse error
    }
  }

  try {
    const cachedTitle = readCachedTitle(database, cacheKey)
    const needsTitleTrans = Boolean(metaObj.name && !cachedTitle && !PT_TITLE_HINT_RE.test(metaObj.name))
    const videos = Array.isArray(metaObj.videos) ? metaObj.videos : []
    const epSample = videos.slice(0, 40)
    const SEP = '\n[[[SC_SEP]]]\n'
    const parts = [
      needsTitleTrans ? metaObj.name : '',
      metaObj.description || '',
      ...epSample.map((v) => v.title || ''),
      ...epSample.map((v) => v.overview || ''),
    ]
    const joined = parts.join(SEP)
    let translatedParts = parts
    if (joined.trim().length > 0 && joined.length <= 12000) {
      const translated = await translateTextChunk(joined)
      const split = translated.split(/\s*\[\[\[SC_SEP\]\]\]\s*/)
      if (split.length === parts.length) {
        translatedParts = split
      }
    } else if (metaObj.description) {
      translatedParts[1] = await translateTextChunk(metaObj.description)
    }

    const finalTitle = cachedTitle || (needsTitleTrans ? translatedParts[0]?.trim() : '') || metaObj.name
    if (needsTitleTrans && finalTitle && finalTitle !== metaObj.name) {
      writeCachedTitle(database, cacheKey, finalTitle, metaObj.name)
    }

    const localized = {
      ...metaObj,
      name: finalTitle,
      originalName: finalTitle !== metaObj.name ? metaObj.name : metaObj.originalName,
      description: translatedParts[1] || metaObj.description,
      videos: videos.map((v, idx) => {
        if (idx >= epSample.length) return v
        return {
          ...v,
          title: translatedParts[2 + idx]?.trim() || v.title,
          overview: translatedParts[2 + epSample.length + idx]?.trim() || v.overview,
        }
      }),
    }
    ptBrMetaCache.set(cacheKey, localized)
    if (ptBrMetaCache.size > 200) {
      const firstKey = ptBrMetaCache.keys().next().value
      if (firstKey) ptBrMetaCache.delete(firstKey)
    }
    if (database) {
      try {
        database
          .prepare(`
            INSERT INTO stremio_meta_cache (cache_key, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
              payload_json = excluded.payload_json,
              updated_at = excluded.updated_at
          `)
          .run(cacheKey, JSON.stringify(localized), Date.now())
      } catch {
        // ignore SQLite cache write error
      }
    }
    return localized
  } catch {
    return metaObj
  }
}

function normalizeMetaPayload(meta, type, metaId) {
  return {
    id: String(meta.id || metaId),
    type: String(meta.type || type),
    name: String(meta.name || 'Sem título'),
    poster: typeof meta.poster === 'string' ? meta.poster : null,
    background: typeof meta.background === 'string' ? meta.background : null,
    description: typeof meta.description === 'string' ? meta.description : '',
    releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
    runtime: meta.runtime ? String(meta.runtime) : null,
    genres: Array.isArray(meta.genres) ? meta.genres : [],
    videos: Array.isArray(meta.videos)
      ? meta.videos.map((v) => ({
          id: String(v.id || ''),
          title: String(v.title || v.name || `Episódio ${v.episode ?? ''}`),
          season: typeof v.season === 'number' ? v.season : null,
          episode: typeof v.episode === 'number' ? v.episode : null,
          thumbnail: typeof v.thumbnail === 'string' ? v.thumbnail : null,
          overview: typeof v.overview === 'string' ? v.overview : '',
        }))
      : [],
  }
}

export async function fetchAddonMeta(database, addonId, { type, metaId }) {
  ensureStremioAddonsTable(database)
  const addon = serializeAddonRow(database.prepare('SELECT * FROM stremio_addons WHERE id = ?').get(addonId))
  if (!addon) return null
  assertSafeSegment(type, 'Tipo')
  assertSafeSegment(metaId, 'ID de mídia')

  const targetUrl = `${addon.baseUrl}/meta/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}.json`
  let meta = null
  try {
    const response = await fetch(targetUrl, {
      headers: { Accept: 'application/json', 'User-Agent': ADDON_USER_AGENT },
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok) {
      const payload = await response.json().catch(() => ({}))
      meta = payload?.meta || null
    }
  } catch {
    meta = null
  }

  // Enrich missing metadata or empty series episode lists via Cinemeta / Anime Kitsu.
  if (!meta || (type === 'series' && (!Array.isArray(meta.videos) || meta.videos.length === 0))) {
    let fallback = await fetchRawFallbackMeta(type, metaId)
    if ((!fallback || !Array.isArray(fallback.videos) || fallback.videos.length === 0) && type === 'series' && meta?.name) {
      const searchHits = await searchAddonFallback(meta.name).catch(() => [])
      const hit = searchHits.find((h) => h.type === 'series' && h.id) ?? searchHits.find((h) => h.id)
      if (hit?.id) {
        fallback = await fetchRawFallbackMeta('series', hit.id)
      }
    }
    if (!meta && fallback) {
      meta = fallback
    } else if (meta && fallback?.videos?.length) {
      meta = {
        ...meta,
        videos: fallback.videos,
        background: meta.background || fallback.background,
        description: meta.description || fallback.description,
      }
    }
  }

  if (!meta) return null
  return await localizeMetaToPtBr(normalizeMetaPayload(meta, type, metaId), database)
}

function isSafeHttpUrl(candidate) {
  try {
    const parsed = new URL(String(candidate || ''))
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function parseStreamHealth(titleText) {
  const text = String(titleText || '')
  const seedMatch = text.match(/(?:👤|👥|seeds?:?|seeders?:?)\s*(\d+)/i)
  const sizeMatch = text.match(/(\d+(?:[.,]\d+)?\s*(?:GB|MB|GiB|MiB))/i)
  return {
    seeders: seedMatch ? Number(seedMatch[1]) : null,
    sizeLabel: sizeMatch ? sizeMatch[1] : null,
  }
}

export async function queryAddonStreams(database, { type, id, addonId }) {
  ensureStremioAddonsTable(database)
  assertSafeSegment(type, 'Tipo')
  assertSafeSegment(id, 'ID de mídia')

  const allAddons = listStremioAddons(database).filter((addon) => addon.enabled)
  const targets = allAddons.filter((addon) => {
    if (addonId && addon.id !== addonId) return false
    if (!addon.resources.includes('stream')) return false
    if (addon.configRequired) return false
    if (addon.types.length > 0 && !addon.types.includes(type)) return false
    return true
  })

  const settled = await Promise.allSettled(
    targets
      .filter((addon) => addonId || !isAddonInCooldown(addon.id))
      .map(async (addon) => {
        const started = Date.now()
        const url = `${addon.baseUrl}/stream/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`
        try {
          const response = await fetch(url, {
            headers: { Accept: 'application/json', 'User-Agent': ADDON_USER_AGENT },
            signal: AbortSignal.timeout(8500),
          })
          if (!response.ok) {
            recordAddonOutcome(addon.id, false, Date.now() - started, { rateLimited: response.status === 429 })
            return []
          }
          recordAddonOutcome(addon.id, true, Date.now() - started)
          const payload = await response.json().catch(() => ({}))
          const streams = Array.isArray(payload?.streams) ? payload.streams : []
          return streams
            .filter((stream) => {
              const hasPlayable = isSafeHttpUrl(stream?.url) || typeof stream?.infoHash === 'string'
              if (hasPlayable) return true
              const text = `${stream?.name || ''} ${stream?.title || ''} ${stream?.description || ''}`
              const ext = String(stream?.externalUrl || '')
              if (SPAM_STREAM_RE.test(text)) return false
              if (/discord\.gg|livepix/i.test(ext)) return false
              return true
            })
            .map((stream) => {
              const titleStr = String(stream.title || stream.description || stream.name || 'Stream')
              const health = parseStreamHealth(`${stream.name || ''} ${titleStr}`)
              const rawProxyHeaders = stream.behaviorHints?.proxyHeaders?.request
              const proxyHeaders =
                rawProxyHeaders && typeof rawProxyHeaders === 'object'
                  ? Object.fromEntries(
                      Object.entries(rawProxyHeaders).filter(
                        ([k, v]) => /^(referer|user-agent|origin|accept)$/i.test(k) && typeof v === 'string',
                      ),
                    )
                  : null
              return {
                addonId: addon.id,
                addonName: addon.name,
                addonLanguage: addon.resolvedLanguage,
                name: String(stream.name || addon.name),
                title: titleStr,
                url: isSafeHttpUrl(stream.url) ? stream.url : null,
                isDirectHttp: isSafeHttpUrl(stream.url),
                externalUrl: isSafeHttpUrl(stream.externalUrl) ? stream.externalUrl : null,
                proxyHeaders: proxyHeaders && Object.keys(proxyHeaders).length > 0 ? proxyHeaders : null,
                notWebReady: Boolean(stream.behaviorHints?.notWebReady),
                ytId:
                  typeof stream.ytId === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(stream.ytId)
                    ? stream.ytId
                    : null,
                infoHash: typeof stream.infoHash === 'string' ? stream.infoHash : null,
                fileIdx: Number.isInteger(stream.fileIdx) ? stream.fileIdx : null,
                trackers: Array.isArray(stream.sources)
                  ? stream.sources
                      .filter((s) => typeof s === 'string' && s.startsWith('tracker:'))
                      .map((s) => s.slice(8))
                      .slice(0, 12)
                  : [],
                seeders: health.seeders,
                sizeLabel: health.sizeLabel,
              }
            })
        } catch {
          recordAddonOutcome(addon.id, false, Date.now() - started)
          return []
        }
      }),
  )

  return settled
    .filter((entry) => entry.status === 'fulfilled')
    .flatMap((entry) => entry.value)
    .sort((a, b) => (b.seeders ?? -1) - (a.seeders ?? -1))
}

function subtitleLanguageRank(lang) {
  const l = String(lang || '').toLowerCase()
  if (l === 'pob' || l === 'pt-br' || l === 'ptbr' || l.includes('brazil')) return 0
  if (l === 'por' || l === 'pt' || l.startsWith('portug')) return 1
  if (l === 'eng' || l === 'en') return 2
  if (l === 'spa' || l === 'es') return 3
  return 4
}

export async function queryAddonSubtitles(database, { type, id }) {
  ensureStremioAddonsTable(database)
  assertSafeSegment(type, 'Tipo')
  assertSafeSegment(id, 'ID de mídia')

  const targets = listStremioAddons(database).filter(
    (addon) => addon.enabled && addon.resources.includes('subtitles'),
  )

  const settled = await Promise.allSettled(
    targets
      .filter((addon) => !isAddonInCooldown(addon.id))
      .map(async (addon) => {
        const started = Date.now()
        const url = `${addon.baseUrl}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`
        try {
          const response = await fetch(url, {
            headers: { Accept: 'application/json', 'User-Agent': ADDON_USER_AGENT },
            signal: AbortSignal.timeout(4500),
          })
          if (!response.ok) {
            recordAddonOutcome(addon.id, false, Date.now() - started)
            return []
          }
          recordAddonOutcome(addon.id, true, Date.now() - started)
          const payload = await response.json().catch(() => ({}))
          const subs = Array.isArray(payload?.subtitles) ? payload.subtitles : []
          return subs
            .filter((sub) => isSafeHttpUrl(sub?.url))
            .map((sub) => ({
              addonId: addon.id,
              addonName: addon.name,
              id: String(sub.id || sub.url),
              lang: String(sub.lang || 'und'),
              url: sub.url,
            }))
        } catch {
          recordAddonOutcome(addon.id, false, Date.now() - started)
          return []
        }
      }),
  )

  return settled
    .filter((entry) => entry.status === 'fulfilled')
    .flatMap((entry) => entry.value)
    .sort((a, b) => subtitleLanguageRank(a.lang) - subtitleLanguageRank(b.lang))
}

export async function searchAddonFallback(query, database = null, options = {}) {
  const q = String(query || '').trim()
  if (!q) return []
  const preferEnQuery = String(options?.preferEnQuery || '').trim()
  const skipRawImdb = Boolean(options?.skipRawImdb && preferEnQuery)
  const cacheKey = `search:${q.toLowerCase()}:${preferEnQuery.toLowerCase()}:${skipRawImdb ? '1' : '0'}`
  const cached = getCachedAddonResponse(cacheKey)
  if (cached) return cached

  if (/^tt\d{5,10}$/i.test(q)) {
    const id = q.toLowerCase()
    const results = await Promise.allSettled(
      ['movie', 'series'].map(async (type) => {
        const res = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(id)}.json`, {
          signal: AbortSignal.timeout(6000),
        })
        if (!res.ok) return null
        const data = await res.json().catch(() => null)
        const meta = data?.meta
        if (!meta) return null
        return {
          id: String(meta.id || id),
          type: String(meta.type || type),
          name: String(meta.name || id),
          poster: typeof meta.poster === 'string' ? meta.poster : null,
          background: typeof meta.background === 'string' ? meta.background : null,
          description: typeof meta.description === 'string' ? meta.description : '',
          releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
          genres: Array.isArray(meta.genres) ? meta.genres : [],
        }
      }),
    )
    const idMetas = results.filter((r) => r.status === 'fulfilled' && r.value).map((r) => r.value)
    return await localizeMetasTitlesToPtBr(database, idMetas)
  }

  const imdbTerm = skipRawImdb ? preferEnQuery : q
  const imdbPromise = fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(imdbTerm)}.json`, {
    headers: { 'User-Agent': ADDON_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(3500),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const items = Array.isArray(data?.d) ? data.d : []
      return items
        .filter(
          (item) =>
            /^tt\d+$/i.test(String(item?.id || '')) &&
            /^(movie|feature|tvMovie|tvSeries|tvMiniSeries)$/i.test(String(item?.qid || '')),
        )
        .slice(0, 10)
        .map((item) => {
          const qid = String(item.qid || '').toLowerCase()
          const isSeries = qid === 'tvseries' || qid === 'tvminiseries'
          return {
            id: String(item.id),
            type: isSeries ? 'series' : 'movie',
            name: String(item.l || 'Sem título'),
            poster: typeof item.i?.imageUrl === 'string' ? item.i.imageUrl : null,
            background: null,
            description: typeof item.s === 'string' ? item.s : '',
            releaseInfo: item.y ? String(item.y) : null,
            genres: [],
            addonName: 'IMDb PT-BR',
          }
        })
    })
    .catch(() => [])

  const enQuery = preferEnQuery || (await translatePtToEn(q))
  const cinemetaTerms = skipRawImdb
    ? [enQuery]
    : [...new Set([q, enQuery].map((t) => t.trim()).filter(Boolean))]
  const cinemetaPromises = cinemetaTerms.flatMap((term) =>
    ['movie', 'series'].map(async (type) => {
      const url = `https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(term)}.json`
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) })
      if (!res.ok) return []
      const data = await res.json().catch(() => ({}))
      const metas = Array.isArray(data?.metas) ? data.metas : []
      return metas.slice(0, 12).map((meta) => ({
        id: String(meta.id || ''),
        type: String(meta.type || type),
        name: String(meta.name || 'Sem título'),
        poster: typeof meta.poster === 'string' ? meta.poster : null,
        background: typeof meta.background === 'string' ? meta.background : null,
        description: typeof meta.description === 'string' ? meta.description : '',
        releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
        imdbRating: meta.imdbRating ? Number(meta.imdbRating) : null,
        genres: Array.isArray(meta.genres) ? meta.genres.filter((g) => typeof g === 'string') : [],
        addonName: 'Cinemeta',
      }))
    }),
  )

  const [imdbHits, ...cinemetaChunks] = await Promise.all([imdbPromise, ...cinemetaPromises])
  const seen = new Set()
  const merged = [...imdbHits, ...cinemetaChunks.flat()]
    .filter((item) => {
      if (!item.id) return false
      const key = `${item.type}:${item.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 24)

  const localized = await localizeMetasTitlesToPtBr(database, merged)
  setCachedAddonResponse(cacheKey, localized)
  return localized
}

async function fetchRawFallbackMeta(type, metaId) {
  const candidates = metaId.startsWith('kitsu:')
    ? [
        `https://anime-kitsu.strem.fun/meta/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}.json`,
        `https://v3-cinemeta.strem.io/meta/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}.json`,
      ]
    : [`https://v3-cinemeta.strem.io/meta/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}.json`]

  for (const url of candidates) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) continue
      const payload = await response.json().catch(() => ({}))
      if (payload?.meta) return payload.meta
    } catch {
      // try next fallback
    }
  }
  return null
}

export async function fetchFallbackMeta(type, metaId, database = null) {
  assertSafeSegment(type, 'Tipo')
  assertSafeSegment(metaId, 'ID de mídia')
  const meta = await fetchRawFallbackMeta(type, metaId)
  if (!meta) return null
  return await localizeMetaToPtBr(normalizeMetaPayload(meta, type, metaId), database)
}
