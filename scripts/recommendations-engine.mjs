import { fetchAddonCatalog, listStremioAddons, localizeMetasTitlesToPtBr } from './stremio-addons.mjs'

const KIDS_BLOCKED_GENRES = new Set(['horror', 'crime'])
const STOP_WORDS = new Set([
  'para', 'como', 'mais', 'sobre', 'entre', 'apos', 'antes', 'onde', 'quando', 'qual',
  'quais', 'numa', 'num', 'pelo', 'pela', 'pelos', 'pelas', 'with', 'from', 'that',
  'this', 'into', 'they', 'their', 'about', 'after', 'before', 'when', 'where', 'have',
])

const recommendationCache = new Map()
const RECOMMENDATION_TTL_MS = 10 * 60 * 1000

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function tokenizeOverview(overview) {
  const words = normalize(overview)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
  return [...new Set(words)].slice(0, 12)
}

function getDecadeBucket(yearVal) {
  const match = String(yearVal || '').match(/\d{4}/)
  if (!match) return ''
  const y = Number(match[0])
  if (!Number.isFinite(y) || y < 1920) return ''
  return `dec:${Math.floor(y / 10) * 10}`
}

function isKidsBlocked(genres, title) {
  if ((genres || []).some((g) => KIDS_BLOCKED_GENRES.has(normalize(g)))) return true
  if (/\b(terror|horror|south park|deadpool|\+18)\b/i.test(normalize(title))) return true
  return false
}

function seededUnitJitter(key, seed) {
  let h = (seed ^ 0x811c9dc5) >>> 0
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return ((h % 1000) / 1000) * 0.9 - 0.45
}

function addToFeatureVector(vec, { genres = [], year = null, overview = '' }, weight) {
  for (const g of genres) {
    const key = `g:${normalize(g)}`
    if (key.length > 2) vec.set(key, (vec.get(key) || 0) + weight * 3)
  }
  const dec = getDecadeBucket(year)
  if (dec) vec.set(dec, (vec.get(dec) || 0) + weight * 1)
  for (const tok of tokenizeOverview(overview)) {
    const key = `t:${tok}`
    vec.set(key, (vec.get(key) || 0) + weight * 0.5)
  }
}

function buildCandidateVector({ genres = [], year = null, overview = '' }) {
  const vec = new Map()
  addToFeatureVector(vec, { genres, year, overview }, 1)
  return vec
}

function cosineSimilarity(vecA, vecB) {
  if (vecA.size === 0 || vecB.size === 0) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (const [k, va] of vecA.entries()) {
    normA += va * va
    const vb = vecB.get(k) || 0
    if (vb !== 0) dot += va * vb
  }
  for (const vb of vecB.values()) {
    normB += vb * vb
  }
  if (normA <= 0 || normB <= 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function titlePrefix(title) {
  return normalize(title)
    .replace(/[:\-–].*$/, '')
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
}

function itemSimilarity(a, b) {
  const ga = new Set((a.genres || []).map(normalize).filter(Boolean))
  const gb = new Set((b.genres || []).map(normalize).filter(Boolean))
  let jaccard = 0
  if (ga.size > 0 && gb.size > 0) {
    let inter = 0
    for (const g of ga) if (gb.has(g)) inter += 1
    const union = ga.size + gb.size - inter
    jaccard = union > 0 ? inter / union : 0
  }
  const prefA = titlePrefix(a.title)
  const prefB = titlePrefix(b.title)
  const sameFranchise = prefA.length >= 4 && prefA === prefB ? 0.45 : 0
  return Math.min(1, jaccard * 0.75 + sameFranchise)
}

/**
 * Multi-signal personalized recommender combining weighted taste vectors
 * (ratings, recency-decayed watches, watchlist, community recommendations),
 * Bayesian quality priors, and Maximal Marginal Relevance (MMR) diversity re-ranking.
 */
export function buildProfileRecommendations({
  localItems = [],
  onlineItems = [],
  profileSignals = {},
  isKids = false,
  seed = Date.now(),
  limit = 18,
}) {
  const tasteVector = new Map()
  const nowMs = Date.now()

  for (const r of profileSignals.ratedItems || []) {
    const score = Number(r.score || 0)
    const weight = score >= 7 ? (score - 5) * 1.6 : score <= 4 ? -2.5 : 0
    if (weight !== 0) addToFeatureVector(tasteVector, r, weight)
  }

  for (const w of profileSignals.watchedItems || []) {
    const ratio = Number(w.ratio || 0)
    const ageDays = Math.max(0, (nowMs - Number(w.updatedAtMs || nowMs)) / (24 * 3600 * 1000))
    if (ratio >= 0.8) {
      const recency = Math.exp(-ageDays / 30)
      addToFeatureVector(tasteVector, w, 3.0 * Math.max(0.35, recency))
    } else if (ratio >= 0.05 && ratio <= 0.25 && ageDays > 7) {
      addToFeatureVector(tasteVector, w, -1.0)
    }
  }

  for (const wl of profileSignals.watchlistItems || []) {
    addToFeatureVector(tasteVector, wl, 2.5)
  }

  const socialTitles = new Set((profileSignals.socialRecommendedTitles || []).map(normalize).filter(Boolean))
  const localTitleSet = new Set(
    localItems
      .filter((item) => item.sourceStatus !== 'offline')
      .map((item) => normalize(item.title))
      .filter(Boolean),
  )

  const candidates = []
  const seenKeys = new Set()

  for (const item of localItems) {
    if (item.sourceStatus === 'offline') continue
    if ((item.progress ?? 0) >= 90 || item.resume) continue
    if (isKids && isKidsBlocked(item.genres, item.title)) continue

    const key = `local:${item.id}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)

    const candVec = buildCandidateVector(item)
    const sim = Math.max(0, cosineSimilarity(tasteVector, candVec))
    const affinityScore = sim * 12
    const socialBoost = socialTitles.has(normalize(item.title)) ? 8 : 0
    const qualityPrior =
      (item.rating?.score >= 7.5 ? 2.5 : item.rating?.score >= 6.5 ? 1.5 : 0) +
      (item.artwork?.posterUrl || item.artwork?.bannerUrl ? 1.5 : 0) +
      1.5 // Instant local play bonus
    const jitter = seededUnitJitter(key, seed)

    let reason = 'Baseado no seu perfil'
    if (socialBoost > 0) reason = 'Indicado na Comunidade'
    else if (affinityScore >= 4) reason = 'Combina com seus favoritos'

    candidates.push({
      key,
      source: 'local',
      id: item.id,
      kind: item.kind === 'Série' ? 'series' : 'movie',
      title: item.title,
      year: item.year ?? null,
      poster: item.artwork?.posterUrl || item.artwork?.bannerUrl || null,
      overview: item.overview || '',
      genres: item.genres || [],
      rating: item.rating?.score ?? null,
      addonName: 'Acervo Local',
      isLocalAvailable: true,
      reason,
      relevance: affinityScore + socialBoost + qualityPrior + jitter,
    })
  }

  for (const item of onlineItems) {
    const itemType = item.type === 'movie' ? 'movie' : 'series'
    if (isKids && isKidsBlocked(item.genres, item.name)) continue

    const key = `online:${itemType}:${item.id}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)

    const normName = normalize(item.name)
    const isLocalAvailable = localTitleSet.has(normName) || localTitleSet.has(normalize(item.originalName || ''))
    const candVec = buildCandidateVector({
      genres: item.genres || [],
      year: item.releaseInfo,
      overview: item.description || '',
    })
    const sim = Math.max(0, cosineSimilarity(tasteVector, candVec))
    const affinityScore = sim * 12
    const socialBoost = socialTitles.has(normName) ? 8 : 0
    const imdbVal = Number(item.imdbRating || 0)
    const qualityPrior =
      (imdbVal >= 7.5 ? 3.0 : imdbVal >= 6.8 ? 1.8 : imdbVal >= 6.0 ? 0.8 : 0) +
      (item.poster ? 1.0 : 0) +
      (item.description ? 0.5 : 0)
    const jitter = seededUnitJitter(key, seed)

    let reason = 'Descoberta para o seu perfil'
    if (socialBoost > 0) reason = 'Indicado na Comunidade'
    else if (imdbVal >= 7.5 && affinityScore >= 3) reason = `Nota ${imdbVal.toFixed(1)} · Para você`
    else if (affinityScore >= 4) reason = 'Combina com seus favoritos'

    candidates.push({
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
      isLocalAvailable,
      reason,
      relevance: affinityScore + socialBoost + qualityPrior + jitter,
    })
  }

  if (candidates.length === 0) return []

  const maxRel = Math.max(...candidates.map((c) => c.relevance), 1)
  const remaining = [...candidates].sort((a, b) => b.relevance - a.relevance).slice(0, 80)
  const selected = []
  const lambda = 0.62
  let localPicked = 0
  let onlinePicked = 0

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0
    let bestMmr = -Infinity

    for (let i = 0; i < remaining.length; i += 1) {
      const cand = remaining[i]
      const normRel = cand.relevance / maxRel
      let maxSim = 0
      for (const prev of selected) {
        const s = itemSimilarity(cand, prev)
        if (s > maxSim) maxSim = s
      }
      // Encourage balanced Local + Online mix when both pools have candidates
      let balanceBonus = 0
      if (selected.length >= 2) {
        if (cand.source === 'online' && onlinePicked < Math.floor(selected.length / 2)) balanceBonus = 0.08
        else if (cand.source === 'local' && localPicked < Math.floor(selected.length / 2)) balanceBonus = 0.08
      }
      const mmrScore = lambda * normRel - (1 - lambda) * maxSim + balanceBonus
      if (mmrScore > bestMmr) {
        bestMmr = mmrScore
        bestIdx = i
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1)
    if (chosen.source === 'local') localPicked += 1
    else onlinePicked += 1
    const { relevance: _rel, ...cleanItem } = chosen
    selected.push(cleanItem)
  }

  return selected
}

async function fetchCinemetaGenre(type, genre, skip = 0) {
  try {
    const base = `https://v3-cinemeta.strem.io/catalog/${encodeURIComponent(type)}/top/genre=${encodeURIComponent(genre)}`
    const url = skip > 0 ? `${base}&skip=${skip}.json` : `${base}.json`
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) })
    if (!res.ok) return []
    const data = await res.json().catch(() => ({}))
    const metas = Array.isArray(data?.metas) ? data.metas : []
    return metas.slice(0, 16).map((meta) => ({
      id: String(meta.id || ''),
      type: String(meta.type || type),
      name: String(meta.name || 'Sem título'),
      poster: typeof meta.poster === 'string' ? meta.poster : null,
      background: typeof meta.background === 'string' ? meta.background : null,
      description: typeof meta.description === 'string' ? meta.description : '',
      releaseInfo: meta.releaseInfo ? String(meta.releaseInfo) : null,
      imdbRating: meta.imdbRating ? Number(meta.imdbRating) : null,
      genres: Array.isArray(meta.genres) ? meta.genres.filter((g) => typeof g === 'string') : [genre],
      addonName: 'Cinemeta',
    }))
  } catch {
    return []
  }
}

/**
 * Fetches personalized Local + Online recommendations for the active profile
 * with 10-minute per-profile caching.
 */
export async function fetchProfileRecommendations(
  database,
  { localItems = [], profileId = '', isKids = false, seed = Date.now() },
) {
  const dayKey = new Date().toISOString().slice(0, 10)
  const cacheKey = `${profileId || 'anon'}:${dayKey}:${isKids ? 'kids' : 'std'}`
  const cached = recommendationCache.get(cacheKey)
  if (cached && Date.now() - cached.at < RECOMMENDATION_TTL_MS) {
    return cached.payload
  }

  const localById = new Map(localItems.map((it) => [it.id, it]))
  const localByMediaId = new Map(localItems.filter((it) => it.mediaId).map((it) => [it.mediaId, it]))
  const ratedItems = []
  const watchedItems = []
  const watchlistItems = []
  let socialRecommendedTitles = []

  if (database && profileId) {
    try {
      const ratings = database
        .prepare('SELECT target_type AS targetType, target_id AS targetId, score FROM ratings WHERE profile_id = ? LIMIT 60')
        .all(profileId)
      for (const row of ratings) {
        const item = localById.get(row.targetId) || localByMediaId.get(row.targetId)
        if (item) {
          ratedItems.push({
            genres: item.genres || [],
            year: item.year,
            overview: item.overview || '',
            score: Number(row.score || 0),
          })
        }
      }
    } catch {
      // ignore missing ratings table
    }

    try {
      const progressRows = database
        .prepare('SELECT media_item_id AS mediaId, position_seconds AS pos, duration_seconds AS dur, updated_at AS updatedAt FROM watch_progress WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 60')
        .all(profileId)
      for (const row of progressRows) {
        const item = localById.get(row.mediaId) || localByMediaId.get(row.mediaId)
        if (item && Number(row.dur) > 0) {
          watchedItems.push({
            genres: item.genres || [],
            year: item.year,
            overview: item.overview || '',
            ratio: Number(row.pos || 0) / Number(row.dur || 1),
            updatedAtMs: Date.parse(row.updatedAt || '') || Date.now(),
          })
        }
      }
    } catch {
      // ignore
    }

    try {
      const wlRows = database
        .prepare('SELECT target_id AS targetId FROM watchlist WHERE profile_id = ? LIMIT 50')
        .all(profileId)
      for (const row of wlRows) {
        const item = localById.get(row.targetId) || localByMediaId.get(row.targetId)
        if (item) {
          watchlistItems.push({
            genres: item.genres || [],
            year: item.year,
            overview: item.overview || '',
          })
        }
      }
    } catch {
      // ignore
    }

    try {
      const socialRows = database
        .prepare('SELECT title FROM social_reviews WHERE recommended_to = ? ORDER BY created_at DESC LIMIT 20')
        .all(profileId)
      socialRecommendedTitles = socialRows.map((r) => String(r.title || '')).filter(Boolean)
    } catch {
      // ignore
    }
  }

  // Extract top 3 preferred genres for online catalog fetching
  const genreWeights = new Map()
  for (const r of ratedItems) {
    if (r.score >= 7) for (const g of r.genres) genreWeights.set(g, (genreWeights.get(g) || 0) + 3)
  }
  for (const w of watchedItems) {
    if (w.ratio >= 0.7) for (const g of w.genres) genreWeights.set(g, (genreWeights.get(g) || 0) + 2)
  }
  for (const wl of watchlistItems) {
    for (const g of wl.genres) genreWeights.set(g, (genreWeights.get(g) || 0) + 2)
  }

  const fallbackGenres = isKids ? ['Animation', 'Adventure', 'Comedy'] : ['Action', 'Sci-Fi', 'Thriller']
  const topGenres = [...genreWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g)
    .filter((g) => !isKids || !KIDS_BLOCKED_GENRES.has(normalize(g)))
    .slice(0, 3)
  const queryGenres = topGenres.length > 0 ? topGenres : fallbackGenres

  const onlinePromises = []
  const skip = (Math.abs(seed) % 2) * 20
  for (const genre of queryGenres) {
    onlinePromises.push(fetchCinemetaGenre('movie', genre, skip))
    onlinePromises.push(fetchCinemetaGenre('series', genre, skip))
  }

  if (database) {
    const ptAddons = listStremioAddons(database).filter(
      (a) => a.enabled && a.resolvedLanguage === 'pt-br' && Array.isArray(a.catalogs) && a.catalogs.some((c) => c.type !== 'tv'),
    )
    for (const addon of ptAddons.slice(0, 1)) {
      const cat = addon.catalogs.find((c) => c.type !== 'tv')
      if (cat) {
        onlinePromises.push(
          fetchAddonCatalog(database, addon.id, { type: cat.type, catalogId: cat.id, skip: 0 })
            .then((res) => (res?.metas || []).slice(0, 16).map((m) => ({ ...m, addonName: addon.name })))
            .catch(() => []),
        )
      }
    }
  }

  const onlineChunks = await Promise.all(onlinePromises)
  const rawOnline = onlineChunks.flat()
  const localizedOnline = database ? await localizeMetasTitlesToPtBr(database, rawOnline) : rawOnline

  const items = buildProfileRecommendations({
    localItems,
    onlineItems: localizedOnline,
    profileSignals: { ratedItems, watchedItems, watchlistItems, socialRecommendedTitles },
    isKids,
    seed,
    limit: 18,
  })

  const payload = { items, topGenres: queryGenres }
  recommendationCache.set(cacheKey, { at: Date.now(), payload })
  return payload
}
