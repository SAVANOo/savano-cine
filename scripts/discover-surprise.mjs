import { fetchAddonCatalog, listStremioAddons, localizeMetasTitlesToPtBr, searchAddonFallback } from './stremio-addons.mjs'

export const SURPRISE_THEMES = [
  {
    id: 'action',
    label: 'Adrenalina & Ação',
    genres: ['Action', 'Adventure', 'Thriller', 'War'],
    keywords: ['acao', 'action', 'luta', 'guerra', 'aventura', 'heroi'],
  },
  {
    id: 'comedy',
    label: 'Comédia & Leveza',
    genres: ['Comedy', 'Animation', 'Family'],
    keywords: ['comedia', 'comedy', 'risada', 'engracado', 'leve', 'animacao'],
  },
  {
    id: 'romance',
    label: 'Romance & Emoção',
    genres: ['Drama', 'Romance', 'Music'],
    keywords: ['romance', 'amor', 'drama', 'casal', 'emocionante'],
  },
  {
    id: 'scifi',
    label: 'Ficção & Futuro',
    genres: ['Science Fiction', 'Sci-Fi', 'Fantasy', 'Mystery'],
    keywords: ['ficcao', 'sci-fi', 'espaco', 'futuro', 'alien', 'fantasia'],
  },
  {
    id: 'horror',
    label: 'Terror & Suspense',
    genres: ['Horror', 'Crime', 'Thriller', 'Mystery'],
    keywords: ['terror', 'horror', 'suspense', 'medo', 'crime', 'zumbi'],
  },
  {
    id: 'plot-twist',
    label: 'Plot Twist & Enigmas',
    genres: ['Mystery', 'Thriller', 'Crime'],
    keywords: ['twist', 'misterio', 'enigma', 'detetive', 'psicologico'],
  },
  {
    id: 'time-travel',
    label: 'Viagem no Tempo',
    genres: ['Science Fiction', 'Fantasy', 'Adventure'],
    keywords: ['time travel', 'viagem no tempo', 'tempo', 'futuro'],
  },
  {
    id: 'martial-arts',
    label: 'Artes Marciais',
    genres: ['Action'],
    keywords: ['martial arts', 'kung fu', 'karate', 'luta'],
  },
]

const KIDS_BLOCKED_GENRES = new Set(['horror', 'crime'])

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function seededHash(input, seed) {
  let h = (seed ^ 0x811c9dc5) >>> 0
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

function isKidsBlocked(genres) {
  return (genres || []).some((g) => KIDS_BLOCKED_GENRES.has(normalize(g)))
}

function parseReleaseYear(value) {
  const match = String(value || '').match(/\d{4}/)
  return match ? Number(match[0]) : 0
}

function matchesEra(yearValue, era) {
  if (!era || era === 'all') return true
  const y = parseReleaseYear(yearValue)
  if (!y) return false
  if (era === 'recent') return y >= 2018
  if (era === '2000s') return y >= 2000 && y <= 2017
  if (era === 'classic') return y < 2000
  return true
}

/**
 * Scores, filters, and deterministically shuffles local + online candidates
 * for multi-theme discovery without collapsing to a small static list.
 */
export function buildSurprisePool({
  localItems = [],
  onlineItems = [],
  watchedKeys = new Set(),
  isKids = false,
  themes = [],
  kind = 'all',
  scope = 'both',
  era = 'all',
  excludeWatched = true,
  query = '',
  seed = Date.now(),
  limit = 24,
}) {
  const activeThemes = SURPRISE_THEMES.filter((t) => themes.includes(t.id))
  const targetGenres = new Set(activeThemes.flatMap((t) => t.genres.map((g) => normalize(g))))
  const themeKeywords = activeThemes.flatMap((t) => t.keywords.map(normalize))
  const queryWords = normalize(query)
    .split(/\s+/)
    .filter((w) => w.length >= 2)

  const scored = []
  const seenKeys = new Set()

  if (scope !== 'online') {
    for (const item of localItems) {
      if (item.sourceStatus === 'offline') continue
      if (kind === 'movie' && item.kind !== 'Filme') continue
      if (kind === 'series' && item.kind !== 'Série') continue
      if (!matchesEra(item.year, era)) continue
      if (isKids && isKidsBlocked(item.genres)) continue
      if (excludeWatched && ((item.progress ?? 0) >= 90 || watchedKeys.has(`local:${item.id}`))) continue

      const itemGenres = (item.genres || []).map(normalize)
      const blob = normalize(`${item.title} ${item.overview || ''} ${(item.genres || []).join(' ')}`)
      let matchScore = 0

      if (targetGenres.size > 0) {
        const hits = itemGenres.filter((g) => targetGenres.has(g)).length
        matchScore += hits * 6
      }
      for (const kw of themeKeywords) {
        if (blob.includes(kw)) matchScore += 3
      }
      for (const qw of queryWords) {
        if (blob.includes(qw)) matchScore += 5
      }

      if ((targetGenres.size > 0 || queryWords.length > 0) && matchScore === 0) continue

      const key = `local:${item.id}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)

      scored.push({
        key,
        source: 'local',
        id: item.id,
        kind: item.kind === 'Série' ? 'series' : 'movie',
        title: item.title,
        year: item.year || null,
        poster: item.artwork?.posterUrl || item.artwork?.bannerUrl || null,
        overview: item.overview || '',
        genres: item.genres || [],
        rating: item.rating?.score ?? null,
        addonName: 'Acervo Local',
        matchScore: matchScore + (item.artwork?.posterUrl ? 2 : 0),
        tie: seededHash(key, seed),
      })
    }
  }

  if (scope !== 'local') {
    for (const item of onlineItems) {
      const itemType = item.type === 'movie' ? 'movie' : 'series'
      if (kind === 'movie' && itemType !== 'movie') continue
      if (kind === 'series' && itemType === 'movie') continue
      if (!matchesEra(item.releaseInfo, era)) continue
      if (isKids && isKidsBlocked(item.genres)) continue

      const key = `online:${itemType}:${item.id}`
      if (excludeWatched && watchedKeys.has(key)) continue
      if (seenKeys.has(key)) continue

      const itemGenres = (item.genres || []).map(normalize)
      const blob = normalize(`${item.name} ${item.originalName || ''} ${item.description || ''} ${(item.genres || []).join(' ')}`)
      let matchScore = 0

      if (targetGenres.size > 0) {
        const hits = itemGenres.filter((g) => targetGenres.has(g)).length
        matchScore += hits * 6
      }
      for (const kw of themeKeywords) {
        if (blob.includes(kw)) matchScore += 3
      }
      for (const qw of queryWords) {
        if (blob.includes(qw)) matchScore += 5
      }
      if (item._fromSearch) matchScore += 4

      if ((targetGenres.size > 0 || queryWords.length > 0) && matchScore === 0) continue

      seenKeys.add(key)
      scored.push({
        key,
        source: 'online',
        id: item.id,
        kind: itemType,
        title: item.name,
        year: item.releaseInfo || null,
        poster: item.poster || null,
        overview: item.description || '',
        genres: item.genres || [],
        rating: null,
        addonName: item.addonName || 'Online',
        matchScore: matchScore + (item.poster ? 2 : 0),
        tie: seededHash(key, seed),
      })
    }
  }

  scored.sort((a, b) => {
    const tierA = Math.floor(a.matchScore / 4)
    const tierB = Math.floor(b.matchScore / 4)
    if (tierA !== tierB) return tierB - tierA
    return a.tie - b.tie
  })

  return scored.slice(0, limit).map(({ tie: _tie, ...rest }) => rest)
}

/**
 * Fetches fresh candidates from SQLite local catalog and active Stremio addons
 * for the selected themes/query, returning a diverse ranked deck.
 */
export async function fetchSurpriseRecommendations(
  database,
  { localItems, profileId, isKids = false, themes = [], kind = 'all', scope = 'both', era = 'all', excludeWatched = true, query = '', seed = Date.now() },
) {
  const watchedRows = profileId
    ? database
        .prepare('SELECT media_item_id AS mediaId FROM watch_progress WHERE profile_id = ? AND duration_seconds > 0 AND (position_seconds * 1.0 / duration_seconds) >= 0.9')
        .all(profileId)
    : []
  const watchedKeys = new Set(watchedRows.map((r) => `local:${r.mediaId}`))

  const onlineItems = []
  if (scope !== 'local') {
    const activeThemes = SURPRISE_THEMES.filter((t) => themes.includes(t.id))
    const searchTerms = []
    if (query.trim().length >= 2) searchTerms.push(query.trim())
    for (const theme of activeThemes.slice(0, 2)) {
      searchTerms.push(theme.keywords[1] || theme.keywords[0])
    }

    const addons = listStremioAddons(database)
      .filter((a) => a.enabled && Array.isArray(a.catalogs) && a.catalogs.some((c) => c.type !== 'tv'))
      .sort((a, b) => {
        const rank = (x) =>
          x.id === 'com.fenixflix' ? 0 : x.resolvedLanguage === 'pt-br' ? 1 : x.id === 'pw.ers.netflix-catalog' ? 2 : x.id === 'com.linvo.cinemeta' ? 3 : 4
        return rank(a) - rank(b)
      })
    const skip = (Math.abs(seed) % 3) * 20
    const catalogPromises = []

    for (const addon of addons.slice(0, 3)) {
      const catalogs = (Array.isArray(addon.catalogs) ? addon.catalogs : []).filter((c) => c.type !== 'tv')
      for (const cat of catalogs.slice(0, 2)) {
        if (kind === 'movie' && cat.type !== 'movie') continue
        if (kind === 'series' && cat.type !== 'series') continue
        catalogPromises.push(
          fetchAddonCatalog(database, addon.id, { type: cat.type, catalogId: cat.id, skip })
            .then((res) => (res?.metas || []).map((m) => ({ ...m, addonName: addon.name })))
            .catch(() => []),
        )
      }
    }

    const searchPromises = searchTerms.slice(0, 3).map((term) =>
      searchAddonFallback(term, database)
        .then((metas) => metas.map((m) => ({ ...m, addonName: m.addonName || 'Cinemeta', _fromSearch: true })))
        .catch(() => []),
    )

    const chunks = await Promise.all([...catalogPromises, ...searchPromises])
    for (const chunk of chunks) {
      onlineItems.push(...chunk)
    }
    const localizedOnline = await localizeMetasTitlesToPtBr(database, onlineItems)
    onlineItems.length = 0
    onlineItems.push(...localizedOnline)
  }

  return buildSurprisePool({
    localItems,
    onlineItems,
    watchedKeys,
    isKids,
    themes,
    kind,
    scope,
    era,
    excludeWatched,
    query,
    seed,
  })
}
