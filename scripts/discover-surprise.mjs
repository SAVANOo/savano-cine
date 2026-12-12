import {
  fetchAddonCatalog,
  listStremioAddons,
  localizeMetasTitlesToPtBr,
  searchAddonFallback,
  translatePtToEn,
} from './stremio-addons.mjs'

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

const TOPIC_SYNONYMS = {
  natal: { enQuery: 'christmas', terms: ['natal', 'natalino', 'natalina', 'christmas', 'xmas', 'santa', 'papai noel', 'holiday', 'noel', 'grinch'] },
  halloween: { enQuery: 'halloween', terms: ['halloween', 'dia das bruxas', 'bruxa', 'abobora', 'terror'] },
  zumbi: { enQuery: 'zombie', terms: ['zumbi', 'zumbis', 'zombie', 'zombies', 'mortos vivos', 'undead'] },
  espaco: { enQuery: 'space', terms: ['espaco', 'space', 'astronauta', 'galaxia', 'planeta', 'nave'] },
  'viagem no tempo': { enQuery: 'time travel', terms: ['viagem no tempo', 'time travel', 'linha do tempo', 'paradoxo'] },
  assalto: { enQuery: 'heist', terms: ['assalto', 'roubo', 'heist', 'robbery', 'banco', 'ladrao'] },
  roubo: { enQuery: 'heist', terms: ['roubo', 'assalto', 'heist', 'robbery', 'ladrao'] },
  vinganca: { enQuery: 'revenge', terms: ['vinganca', 'revenge', 'vengeance'] },
  sobrevivencia: { enQuery: 'survival', terms: ['sobrevivencia', 'survival', 'sobreviver', 'naufrago', 'ilha'] },
  distopia: { enQuery: 'dystopia', terms: ['distopia', 'dystopia', 'dystopian', 'pos-apocaliptico'] },
  magia: { enQuery: 'magic', terms: ['magia', 'magic', 'bruxo', 'feiticaria', 'wizard', 'witch'] },
  bruxo: { enQuery: 'wizard', terms: ['bruxo', 'magia', 'wizard', 'witch', 'feiticeiro'] },
  heroi: { enQuery: 'superhero', terms: ['heroi', 'super heroi', 'superhero', 'vingadores', 'marvel', 'dc'] },
  esporte: { enQuery: 'sports', terms: ['esporte', 'sports', 'futebol', 'basquete', 'boxe', 'corrida'] },
  guerra: { enQuery: 'war', terms: ['guerra', 'war', 'batalha', 'soldado', 'exercito'] },
  detetive: { enQuery: 'detective', terms: ['detetive', 'detective', 'investigacao', 'crime', 'misterio'] },
  musica: { enQuery: 'music', terms: ['musica', 'musical', 'music', 'banda', 'cantor'] },
  adolescente: { enQuery: 'teen', terms: ['adolescente', 'teen', 'high school', 'escola', 'colegio'] },
  familia: { enQuery: 'family', terms: ['familia', 'family', 'crianca', 'infantil'] },
  cyberpunk: { enQuery: 'cyberpunk', terms: ['cyberpunk', 'futuro', 'hacker', 'android', 'cyborg'] },
  robo: { enQuery: 'robot', terms: ['robo', 'robot', 'android', 'inteligencia artificial'] },
  vampiro: { enQuery: 'vampire', terms: ['vampiro', 'vampire', 'dracula'] },
  mafia: { enQuery: 'mafia', terms: ['mafia', 'gangster', 'cartel', 'mob'] },
  dinossauro: { enQuery: 'dinosaur', terms: ['dinossauro', 'dinosaur', 'jurassic'] },
  apocalipse: { enQuery: 'apocalypse', terms: ['apocalipse', 'apocalypse', 'fim do mundo', 'pandemia'] },
  alien: { enQuery: 'alien', terms: ['alien', 'alienigena', 'extraterrestre', 'ovni', 'ufo'] },
}

const TOPIC_THEME_QUERIES = {
  'natal:horror': ['christmas horror', 'Krampus', 'Black Christmas', 'Violent Night', 'Silent Night Deadly Night'],
  'natal:romance': ['christmas romance', 'holiday romance', 'Last Christmas', 'The Holiday'],
  'natal:action': ['Violent Night', 'Die Hard', 'christmas action'],
  'natal:comedy': ['christmas comedy', 'Elf', 'Home Alone'],
  'natal:plot-twist': ['christmas thriller', 'christmas mystery'],
}

const KIDS_BLOCKED_GENRES = new Set(['horror', 'crime'])

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function hasWordMatch(normalizedText, term) {
  const cleanTerm = normalize(term).trim()
  if (!cleanTerm || !normalizedText) return false
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(cleanTerm)}(?:$|[^a-z0-9])`, 'i')
  return re.test(normalizedText)
}

export function expandDiscoveryQuery(query, extraEnTerms = []) {
  const clean = normalize(query).trim()
  const rawWords = clean.split(/\s+/).filter((w) => w.length >= 2)
  if (!clean) {
    return { rawWords: [], expandedTerms: [], primaryEnQuery: '', isTopicQuery: false }
  }

  const expandedSet = new Set()
  let primaryEnQuery = ''
  let isTopicQuery = false

  if (TOPIC_SYNONYMS[clean]) {
    const entry = TOPIC_SYNONYMS[clean]
    primaryEnQuery = entry.enQuery
    isTopicQuery = true
    for (const t of entry.terms) expandedSet.add(normalize(t))
  } else {
    for (const word of rawWords) {
      if (TOPIC_SYNONYMS[word]) {
        const entry = TOPIC_SYNONYMS[word]
        if (!primaryEnQuery) primaryEnQuery = entry.enQuery
        isTopicQuery = true
        for (const t of entry.terms) expandedSet.add(normalize(t))
      }
    }
  }

  for (const extra of extraEnTerms) {
    const normExtra = normalize(extra).trim()
    if (normExtra && normExtra.length >= 2) {
      expandedSet.add(normExtra)
      for (const part of normExtra.split(/\s+/)) {
        if (part.length >= 3) expandedSet.add(part)
      }
    }
  }

  // Remove exact rawWords from expandedTerms so they aren't double-counted
  for (const rw of rawWords) expandedSet.delete(rw)

  return {
    rawWords,
    expandedTerms: [...expandedSet],
    primaryEnQuery,
    isTopicQuery,
  }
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

/** Parses runtime labels such as `98 min`, `1h 38min` or plain seconds/minutes numbers. */
export function parseRuntimeMinutes(value) {
  if (value === null || value === undefined) return 0
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value)
  const text = String(value).trim().toLowerCase()
  if (!text) return 0
  const hoursMatch = text.match(/(\d+)\s*h/)
  const minutesMatch = text.match(/(\d+)\s*m/)
  if (hoursMatch || minutesMatch) {
    return Number(hoursMatch?.[1] || 0) * 60 + Number(minutesMatch?.[1] || 0)
  }
  const numeric = Number(text.replace(/[^0-9.]/g, ''))
  return Number.isFinite(numeric) ? Math.round(numeric) : 0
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

function computeQueryScore({ titleNorm, descNorm, rawWords, expandedTerms, fromQuerySearch }) {
  if (rawWords.length === 0) return 0
  let score = 0
  for (const qw of rawWords) {
    if (hasWordMatch(titleNorm, qw)) score += 12
    else if (hasWordMatch(descNorm, qw)) score += 6
  }
  for (const term of expandedTerms) {
    if (hasWordMatch(titleNorm, term)) score += 10
    else if (hasWordMatch(descNorm, term)) score += 5
  }
  if (fromQuerySearch) {
    // Reject obvious prefix false positives (e.g. "Natalia" when searching "Natal")
    const hasPrefixFalsePositive = rawWords.some(
      (qw) => titleNorm.includes(qw) && !hasWordMatch(titleNorm, qw) && score === 0,
    )
    if (!hasPrefixFalsePositive && score > 0) {
      score += 4
    }
  }
  return score
}

function isFamilyWithoutDarkGenre(genres) {
  const normGenres = (genres || []).map(normalize)
  const hasFamily = normGenres.includes('family') || normGenres.includes('animation')
  const hasDark = normGenres.includes('horror') || normGenres.includes('thriller') || normGenres.includes('mystery')
  return hasFamily && !hasDark
}

/**
 * Scores, filters, and deterministically shuffles local + online candidates
 * using word-boundary topic matching, IMDb quality signals, and profile genre affinity.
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
  expandedQueryTerms = [],
  profileAffinityGenres = [],
  minRating = 0,
  maxDurationMin = 0,
  seed = Date.now(),
  limit = 24,
}) {
  const activeThemes = SURPRISE_THEMES.filter((t) => themes.includes(t.id))
  const targetGenres = new Set(activeThemes.flatMap((t) => t.genres.map((g) => normalize(g))))
  const themeKeywords = activeThemes.flatMap((t) => t.keywords.map(normalize))
  const affinitySet = new Set(profileAffinityGenres.map((g) => normalize(g)))
  const { rawWords, expandedTerms } = expandDiscoveryQuery(query, expandedQueryTerms)
  const hasQuery = rawWords.length > 0
  const strictAntiFamilyHorror =
    themes.includes('horror') && !themes.includes('comedy') && !themes.includes('romance')

  const scored = []
  const seenKeys = new Set()

  if (scope !== 'online') {
    for (const item of localItems) {
      if (item.sourceStatus === 'offline') continue
      if (kind === 'movie' && item.kind !== 'Filme') continue
      if (kind === 'series' && item.kind !== 'Série') continue
      if (!matchesEra(item.year, era)) continue
      if (isKids && isKidsBlocked(item.genres)) continue
      if (strictAntiFamilyHorror && isFamilyWithoutDarkGenre(item.genres)) continue
      if (excludeWatched && ((item.progress ?? 0) >= 90 || watchedKeys.has(`local:${item.id}`))) continue
      if (minRating > 0 && Number(item.rating?.score || 0) < minRating) continue

      const itemGenres = (item.genres || []).map(normalize)
      const titleNorm = normalize(item.title)
      const descNorm = normalize(`${item.overview || ''} ${(item.genres || []).join(' ')}`)

      const queryScore = computeQueryScore({
        titleNorm,
        descNorm,
        rawWords,
        expandedTerms,
        fromQuerySearch: false,
      })

      let themeScore = 0
      if (targetGenres.size > 0) {
        themeScore += itemGenres.filter((g) => targetGenres.has(g)).length * 6
      }
      for (const kw of themeKeywords) {
        if (hasWordMatch(titleNorm, kw) || hasWordMatch(descNorm, kw)) themeScore += 3
      }

      if (hasQuery && queryScore === 0) continue
      if (!hasQuery && targetGenres.size > 0 && themeScore === 0) continue

      let qualityScore = item.artwork?.posterUrl ? 2 : 0
      if (item.overview) qualityScore += 1
      if (item.rating?.score && item.rating.score >= 7) qualityScore += 2
      if (itemGenres.some((g) => affinitySet.has(g))) qualityScore += 2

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
        matchesIntersection: Boolean(queryScore > 0 && themeScore > 0),
        matchScore: queryScore + themeScore + qualityScore + (queryScore > 0 && themeScore > 0 ? 10 : 0),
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
      if (strictAntiFamilyHorror && isFamilyWithoutDarkGenre(item.genres)) continue
      if (minRating > 0 && Number(item.imdbRating || 0) < minRating) continue
      if (maxDurationMin > 0) {
        const minutes = parseRuntimeMinutes(item.runtime)
        if (minutes > 0 && minutes > maxDurationMin) continue
      }

      const key = `online:${itemType}:${item.id}`
      if (excludeWatched && watchedKeys.has(key)) continue
      if (seenKeys.has(key)) continue

      const itemGenres = (item.genres || []).map(normalize)
      const titleNorm = normalize(`${item.name} ${item.originalName || ''}`)
      const descNorm = normalize(`${item.description || ''} ${(item.genres || []).join(' ')}`)

      const queryScore = computeQueryScore({
        titleNorm,
        descNorm,
        rawWords,
        expandedTerms,
        fromQuerySearch: Boolean(item._fromQuerySearch || item._fromCombinedSearch),
      })

      let themeScore = 0
      if (targetGenres.size > 0) {
        themeScore += itemGenres.filter((g) => targetGenres.has(g)).length * 6
      }
      for (const kw of themeKeywords) {
        if (hasWordMatch(titleNorm, kw) || hasWordMatch(descNorm, kw)) themeScore += 3
      }
      if (item._fromCombinedSearch) themeScore += 6

      if (hasQuery && queryScore === 0) continue
      if (!hasQuery && targetGenres.size > 0 && themeScore === 0) continue

      const imdbVal = Number(item.imdbRating || 0)
      let qualityScore = item.poster ? 2 : 0
      if (item.description) qualityScore += 1
      if (imdbVal >= 7.0) qualityScore += 3
      else if (imdbVal >= 6.2) qualityScore += 1
      if (itemGenres.some((g) => affinitySet.has(g))) qualityScore += 2

      const matchesIntersection = Boolean((queryScore > 0 && themeScore > 0) || item._fromCombinedSearch)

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
        rating: imdbVal > 0 ? imdbVal : null,
        addonName: item.addonName || 'Online',
        matchesIntersection,
        matchScore: queryScore + themeScore + qualityScore + (matchesIntersection ? 10 : 0),
        tie: seededHash(key, seed),
      })
    }
  }

  let finalPool = scored
  if (hasQuery && activeThemes.length > 0) {
    const strictHits = scored.filter((c) => c.matchesIntersection)
    if (strictHits.length >= 3) {
      finalPool = strictHits
    }
  }

  finalPool.sort((a, b) => {
    const tierA = Math.floor(a.matchScore / 6)
    const tierB = Math.floor(b.matchScore / 6)
    if (tierA !== tierB) return tierB - tierA
    return a.tie - b.tie
  })

  return finalPool.slice(0, limit).map(({ tie: _tie, matchesIntersection: _mi, ...rest }) => rest)
}

/** Interleave two profiles' affinity genres so each contributes equally (group session). */
export function mergeAffinityGenres(primary, secondary, limit = 6) {
  const merged = []
  const seen = new Set()
  for (let i = 0; i < Math.max(primary.length, secondary.length); i += 1) {
    for (const genre of [primary[i], secondary[i]]) {
      if (genre && !seen.has(genre)) {
        seen.add(genre)
        merged.push(genre)
      }
    }
  }
  return merged.slice(0, limit)
}

function getProfileAffinityGenres(database, profileId, localItems) {
  if (!database || !profileId) return []
  try {
    const favRows = database
      .prepare('SELECT media_item_id AS mediaId FROM ratings WHERE profile_id = ? AND score >= 7 LIMIT 30')
      .all(profileId)
    const watchedRows = database
      .prepare('SELECT media_item_id AS mediaId FROM watch_progress WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 30')
      .all(profileId)
    const favIds = new Set([...favRows, ...watchedRows].map((r) => r.mediaId))
    const counts = new Map()
    for (const item of localItems) {
      if (!favIds.has(item.id)) continue
      for (const g of item.genres || []) {
        counts.set(g, (counts.get(g) || 0) + 1)
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g)
  } catch {
    return []
  }
}

async function fetchCinemetaGenreCatalog(type, genre, skip = 0) {
  try {
    const base = `https://v3-cinemeta.strem.io/catalog/${encodeURIComponent(type)}/top/genre=${encodeURIComponent(genre)}`
    const url = skip > 0 ? `${base}&skip=${skip}.json` : `${base}.json`
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) })
    if (!res.ok) return []
    const data = await res.json().catch(() => ({}))
    const metas = Array.isArray(data?.metas) ? data.metas : []
    return metas.slice(0, 20).map((meta) => ({
      id: String(meta.id || ''),
      type: String(meta.type || type),
      name: String(meta.name || 'Sem título'),
      poster: typeof meta.poster === 'string' ? meta.poster : null,
      background: typeof meta.background === 'string' ? meta.background : null,
      description: typeof meta.description === 'string' ? meta.description : '',
      releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
      imdbRating: meta.imdbRating ? Number(meta.imdbRating) : null,
      genres: Array.isArray(meta.genres) ? meta.genres.filter((g) => typeof g === 'string') : [genre],
      runtime: meta.runtime ? String(meta.runtime) : null,
      addonName: 'Cinemeta',
    }))
  } catch {
    return []
  }
}

/**
 * Fetches fresh candidates from SQLite local catalog, Cinemeta genre catalogs,
 * and active Stremio addons using semantic topic expansion & profile affinity.
 */
export async function fetchSurpriseRecommendations(
  database,
  { localItems, profileId, groupProfileId = '', isKids = false, themes = [], kind = 'all', scope = 'both', era = 'all', excludeWatched = true, query = '', minRating = 0, maxDurationMin = 0, seed = Date.now() },
) {
  const watchedRows = profileId
    ? database
        .prepare('SELECT media_item_id AS mediaId FROM watch_progress WHERE profile_id = ? AND duration_seconds > 0 AND (position_seconds * 1.0 / duration_seconds) >= 0.9')
        .all(profileId)
    : []
  const watchedKeys = new Set(watchedRows.map((r) => `local:${r.mediaId}`))
  const profileAffinityGenres = (() => {
    const primary = getProfileAffinityGenres(database, profileId, localItems)
    if (!groupProfileId || groupProfileId === profileId) return primary
    const secondary = getProfileAffinityGenres(database, groupProfileId, localItems)
    return mergeAffinityGenres(primary, secondary)
  })()

  const cleanQuery = String(query || '').trim()
  const extraEnTerms = []
  let queryInfo = expandDiscoveryQuery(cleanQuery)
  if (cleanQuery.length >= 2 && !queryInfo.primaryEnQuery) {
    const translatedEn = await translatePtToEn(cleanQuery).catch(() => '')
    if (translatedEn && normalize(translatedEn) !== normalize(cleanQuery)) {
      extraEnTerms.push(translatedEn)
      queryInfo = expandDiscoveryQuery(cleanQuery, extraEnTerms)
    }
  }

  const onlineItems = []
  if (scope !== 'local') {
    const activeThemes = SURPRISE_THEMES.filter((t) => themes.includes(t.id))
    const promises = []

    if (cleanQuery.length >= 2) {
      const preferEn = queryInfo.primaryEnQuery || extraEnTerms[0] || ''
      if (activeThemes.length > 0 && preferEn) {
        const cleanTopicKey = normalize(cleanQuery)
        const combinedList = []
        for (const t of activeThemes.slice(0, 2)) {
          const mapped = TOPIC_THEME_QUERIES[`${cleanTopicKey}:${t.id}`]
          if (mapped) combinedList.push(...mapped)
          else if (t.genres[0]) combinedList.push(`${preferEn} ${t.genres[0]}`)
        }
        for (const combinedTerm of [...new Set(combinedList)].slice(0, 4)) {
          promises.push(
            searchAddonFallback(combinedTerm, database, { preferEnQuery: combinedTerm, skipRawImdb: true })
              .then((metas) => metas.map((m) => ({ ...m, addonName: m.addonName || 'Cinemeta', _fromCombinedSearch: true })))
              .catch(() => []),
          )
        }
      }
      promises.push(
        searchAddonFallback(cleanQuery, database, {
          preferEnQuery: preferEn,
          skipRawImdb: queryInfo.isTopicQuery,
        })
          .then((metas) => metas.map((m) => ({ ...m, addonName: m.addonName || 'Cinemeta', _fromQuerySearch: true })))
          .catch(() => []),
      )
    } else {
      // Fetch targeted Cinemeta genre catalogs when themes are selected (no query)
      const skip = (Math.abs(seed) % 2) * 20
      const targetGenres = [...new Set(activeThemes.flatMap((t) => t.genres))].slice(0, 3)
      const typesToFetch = kind === 'movie' ? ['movie'] : kind === 'series' ? ['series'] : ['movie', 'series']
      for (const genre of targetGenres) {
        for (const t of typesToFetch) {
          promises.push(fetchCinemetaGenreCatalog(t, genre, skip))
        }
      }

      const addons = listStremioAddons(database)
        .filter((a) => a.enabled && Array.isArray(a.catalogs) && a.catalogs.some((c) => c.type !== 'tv'))
        .sort((a, b) => {
          const rank = (x) =>
            x.id === 'com.fenixflix' ? 0 : x.resolvedLanguage === 'pt-br' ? 1 : x.id === 'pw.ers.netflix-catalog' ? 2 : x.id === 'com.linvo.cinemeta' ? 3 : 4
          return rank(a) - rank(b)
        })
      for (const addon of addons.slice(0, 3)) {
        const catalogs = (Array.isArray(addon.catalogs) ? addon.catalogs : []).filter((c) => c.type !== 'tv')
        for (const cat of catalogs.slice(0, 2)) {
          if (kind === 'movie' && cat.type !== 'movie') continue
          if (kind === 'series' && cat.type !== 'series') continue
          promises.push(
            fetchAddonCatalog(database, addon.id, { type: cat.type, catalogId: cat.id, skip })
              .then((res) => (res?.metas || []).map((m) => ({ ...m, addonName: addon.name })))
              .catch(() => []),
          )
        }
      }
    }

    const chunks = await Promise.all(promises)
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
    query: cleanQuery,
    expandedQueryTerms: [...queryInfo.expandedTerms, ...extraEnTerms],
    profileAffinityGenres,
    minRating,
    maxDurationMin,
    seed,
  })
}
