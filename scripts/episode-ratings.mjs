/**
 * Episode rating enrichment for series detail views.
 *
 * Ratings come from TMDB when `TMDB_API_KEY` is configured; results are cached in
 * SQLite (`episode_ratings_cache`) so the detail view stays fast and works offline
 * for previously consulted shows.
 */

export function ensureEpisodeRatingsCache(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS episode_ratings_cache (
      cache_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `)
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7

function cacheKey(query, season) {
  return `${String(query).trim().toLowerCase()}::${season}`
}

function readCache(database, key) {
  try {
    const row = database
      .prepare('SELECT payload, updated_at AS updatedAt FROM episode_ratings_cache WHERE cache_key = ?')
      .get(key)
    if (!row) return null
    if (Date.now() - Number(row.updatedAt) > CACHE_TTL_MS) return null
    return JSON.parse(row.payload)
  } catch {
    return null
  }
}

function writeCache(database, key, payload) {
  try {
    database
      .prepare(`
        INSERT INTO episode_ratings_cache (cache_key, payload, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
      `)
      .run(key, JSON.stringify(payload), Date.now())
  } catch {
    // cache is best-effort only
  }
}

/**
 * Maps a season's episode ratings from a TMDB season payload.
 * Returns `{ "S:E": number }` and ignores episodes without a vote.
 */
export function mapSeasonEpisodeRatings(seasonNumber, tmdbSeason) {
  const map = {}
  const episodes = Array.isArray(tmdbSeason?.episodes) ? tmdbSeason.episodes : []
  for (const ep of episodes) {
    const number = Number(ep?.episode_number)
    const vote = Number(ep?.vote_average)
    if (!Number.isFinite(number) || number <= 0) continue
    if (!Number.isFinite(vote) || vote <= 0) continue
    map[`${seasonNumber}:${number}`] = Math.round(vote * 10) / 10
  }
  return map
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) return null
  return res.json().catch(() => null)
}

/**
 * Resolves episode ratings for a show/season, using the local cache first and
 * TMDB as the optional upstream source.
 */
export async function fetchEpisodeRatings(database, { query, season, apiKey = process.env.TMDB_API_KEY }) {
  const cleanQuery = String(query || '').trim()
  const seasonNumber = Number(season)
  if (!cleanQuery || !Number.isInteger(seasonNumber) || seasonNumber < 0) {
    return { ratings: {}, source: 'none' }
  }

  const key = cacheKey(cleanQuery, seasonNumber)
  const cached = readCache(database, key)
  if (cached) return { ratings: cached, source: 'cache' }

  const tmdbKey = apiKey?.trim()
  if (!tmdbKey) return { ratings: {}, source: 'none' }

  try {
    const search = await fetchJson(
      `https://api.themoviedb.org/3/search/tv?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(cleanQuery)}&language=pt-BR&include_adult=false`,
    )
    const showId = search?.results?.[0]?.id
    if (!showId) return { ratings: {}, source: 'none' }

    const seasonPayload = await fetchJson(
      `https://api.themoviedb.org/3/tv/${showId}/season/${seasonNumber}?api_key=${encodeURIComponent(tmdbKey)}&language=pt-BR`,
    )
    if (!seasonPayload) return { ratings: {}, source: 'none' }

    const ratings = mapSeasonEpisodeRatings(seasonNumber, seasonPayload)
    if (Object.keys(ratings).length > 0) writeCache(database, key, ratings)
    return { ratings, source: 'tmdb' }
  } catch {
    return { ratings: {}, source: 'none' }
  }
}
