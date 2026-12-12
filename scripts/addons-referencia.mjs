import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { assertSafeExternalUrl, fetchSafeWithRedirects } from './security-url.mjs'

export const ADDON_CATEGORIES = ['metadata', 'subtitles', 'stream']
export const ADDON_LANGUAGES = ['pt-br', 'multi', 'en', 'es']
const MAX_ADDONS = 40
const MAX_DESCRIPTION = 220
const REMOTE_CACHE_TTL_MS = 1000 * 60 * 10

let remoteCache = { at: 0, url: '', feed: null }

function isSafeManifestUrl(value) {
  try {
    const parsed = new URL(String(value))
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

function slug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/**
 * Validates and normalizes a recommendation feed (local file or remote JSON).
 * Entries with unsafe/duplicated manifests are dropped instead of failing the whole feed.
 */
export function normalizeReferralFeed(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const entries = Array.isArray(source.addons) ? source.addons : []
  const seenIds = new Set()
  const seenUrls = new Set()
  const addons = []

  for (const entry of entries) {
    if (addons.length >= MAX_ADDONS) break
    if (!entry || typeof entry !== 'object') continue

    const manifestUrl = String(entry.manifestUrl || '').trim()
    if (!isSafeManifestUrl(manifestUrl)) continue

    const urlKey = manifestUrl.toLowerCase()
    if (seenUrls.has(urlKey)) continue

    const id = slug(entry.id) || slug(entry.name)
    if (!id || seenIds.has(id)) continue

    const category = ADDON_CATEGORIES.includes(entry.category) ? entry.category : 'stream'
    const language = ADDON_LANGUAGES.includes(entry.language) ? entry.language : 'multi'
    const name = String(entry.name || '').trim().slice(0, 80)
    if (!name) continue

    seenIds.add(id)
    seenUrls.add(urlKey)
    addons.push({
      id,
      name,
      manifestUrl,
      category,
      language,
      description: String(entry.description || '').trim().slice(0, MAX_DESCRIPTION),
      default: entry.default === true,
    })
  }

  const updatedAt =
    typeof source.updatedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(source.updatedAt)
      ? source.updatedAt.slice(0, 10)
      : null

  return {
    version: Number.isInteger(source.version) ? source.version : 1,
    updatedAt,
    addons,
  }
}

/** Reads the feed shipped with the repository (`public/addons-referencia.json`). */
export function readLocalReferralFeed(projectRoot) {
  const candidates = [
    path.resolve(projectRoot, 'public', 'addons-referencia.json'),
    path.resolve(projectRoot, 'dist', 'addons-referencia.json'),
  ]
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue
    try {
      return normalizeReferralFeed(JSON.parse(readFileSync(filePath, 'utf8')))
    } catch {
      // try next candidate
    }
  }
  return { version: 1, updatedAt: null, addons: [] }
}

async function fetchRemoteFeed(remoteUrl) {
  if (remoteCache.feed && remoteCache.url === remoteUrl && Date.now() - remoteCache.at < REMOTE_CACHE_TTL_MS) {
    return remoteCache.feed
  }
  await assertSafeExternalUrl(remoteUrl)
  const res = await fetchSafeWithRedirects(remoteUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'SavanoCine/1.0 (+addons-feed)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Feed respondeu HTTP ${res.status}.`)
  const payload = await res.json()
  const feed = normalizeReferralFeed(payload)
  if (feed.addons.length === 0) throw new Error('Feed remoto sem addons válidos.')
  remoteCache = { at: Date.now(), url: remoteUrl, feed }
  return feed
}

/**
 * Resolves the recommendation feed, preferring `CINE_ADDONS_FEED_URL` (e.g. a static
 * GitHub Pages/raw JSON) and falling back to the file shipped with the app.
 */
export async function loadReferralFeed({ projectRoot, remoteUrl = process.env.CINE_ADDONS_FEED_URL } = {}) {
  const local = readLocalReferralFeed(projectRoot)
  const cleanRemote = String(remoteUrl || '').trim()
  if (!cleanRemote) {
    return { ...local, source: local.addons.length > 0 ? 'local' : 'empty' }
  }
  try {
    const feed = await fetchRemoteFeed(cleanRemote)
    return { ...feed, source: 'remote' }
  } catch {
    return { ...local, source: local.addons.length > 0 ? 'local-fallback' : 'empty' }
  }
}
