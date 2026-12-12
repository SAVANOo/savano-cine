import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 days
const DEFAULT_MAX_BYTES = 512 * 1024 * 1024 // 512 MB
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'])

export const ALLOWED_ARTWORK_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
])

function cacheDir(rootDir) {
  const dir = path.resolve(rootDir, 'data', 'artwork-cache')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/** Deterministic cache file name for an external artwork URL. */
export function artworkCacheFilename(rawUrl) {
  const url = String(rawUrl || '')
  const hash = createHash('sha256').update(url).digest('hex').slice(0, 32)
  let ext = '.jpg'
  try {
    const parsedExt = path.extname(new URL(url).pathname).toLowerCase()
    if (ALLOWED_EXTENSIONS.has(parsedExt)) ext = parsedExt
  } catch {
    // fall back to .jpg
  }
  return `${hash}${ext}`
}

/** Returns the cached file path when a fresh copy exists, otherwise null. */
export function readCachedArtwork(rootDir, rawUrl, { ttlMs = DEFAULT_TTL_MS, now = Date.now() } = {}) {
  try {
    const filePath = path.join(cacheDir(rootDir), artworkCacheFilename(rawUrl))
    if (!existsSync(filePath)) return null
    const stats = statSync(filePath)
    if (now - stats.mtimeMs > ttlMs) return null
    return filePath
  } catch {
    return null
  }
}

function totalCacheBytes(dir) {
  let total = 0
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isFile()) continue
    try {
      total += statSync(path.join(dir, entry.name)).size
    } catch {
      // ignore unreadable entries
    }
  }
  return total
}

/** Evicts least-recently-used files until the cache fits within `maxBytes`. */
export function pruneArtworkCache(rootDir, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  const dir = cacheDir(rootDir)
  let total = totalCacheBytes(dir)
  if (total <= maxBytes) return 0
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const filePath = path.join(dir, entry.name)
      const stats = statSync(filePath)
      return { filePath, size: stats.size, atime: stats.atimeMs }
    })
    .sort((a, b) => a.atime - b.atime)

  let removed = 0
  for (const file of files) {
    if (total <= maxBytes) break
    try {
      rmSync(file.filePath, { force: true })
      total -= file.size
      removed += 1
    } catch {
      // ignore
    }
  }
  return removed
}

/** Persists artwork bytes to disk and returns the cached path. */
export function storeArtwork(rootDir, rawUrl, buffer, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  const dir = cacheDir(rootDir)
  const filePath = path.join(dir, artworkCacheFilename(rawUrl))
  writeFileSync(filePath, buffer)
  pruneArtworkCache(rootDir, { maxBytes })
  return filePath
}
