import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSurprisePool, expandDiscoveryQuery, mergeAffinityGenres, SURPRISE_THEMES } from '../../scripts/discover-surprise.mjs'

const LOCAL_SAMPLE = [
  {
    id: 'm1',
    title: 'Interestelar',
    kind: 'Filme',
    year: 2014,
    genres: ['Science Fiction', 'Drama'],
    overview: 'Viagem espacial em busca de um novo lar.',
    artwork: { posterUrl: '/poster1.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
  {
    id: 'm2',
    title: 'Superbad',
    kind: 'Filme',
    year: 2007,
    genres: ['Comedy'],
    overview: 'Comédia escolar adolescente.',
    artwork: { posterUrl: '/poster2.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
  {
    id: 'm3',
    title: 'Invocação do Mal',
    kind: 'Filme',
    year: 2013,
    genres: ['Horror', 'Thriller'],
    overview: 'Terror sobrenatural.',
    artwork: { posterUrl: '/poster3.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
  {
    id: 'm4',
    title: 'Mad Max',
    kind: 'Filme',
    year: 2015,
    genres: ['Action', 'Adventure'],
    overview: 'Ação no deserto.',
    artwork: { posterUrl: '/poster4.jpg' },
    sourceStatus: 'online',
    progress: 95,
  },
]

const ONLINE_SAMPLE = [
  { id: 'tt1', type: 'movie', name: 'Duna: Parte 2', genres: ['Science Fiction', 'Adventure'], poster: '/duna.jpg', addonName: 'Cinemeta' },
  { id: 'tt2', type: 'movie', name: 'Se Beber, Não Case', genres: ['Comedy'], poster: '/hangover.jpg', addonName: 'Cinemeta' },
  { id: 'tt3', type: 'series', name: 'Dark', genres: ['Mystery', 'Science Fiction'], poster: '/dark.jpg', addonName: 'Cinemeta' },
]

test('mergeAffinityGenres interleaves two profiles and de-duplicates', () => {
  assert.deepEqual(mergeAffinityGenres(['Acao', 'Comedia'], ['Terror', 'Acao']), ['Acao', 'Terror', 'Comedia'])
  assert.deepEqual(mergeAffinityGenres([], []), [])
  assert.deepEqual(mergeAffinityGenres(['A', 'B', 'C', 'D'], [], 2), ['A', 'B'])
})

test('buildSurprisePool supports multi-theme selection without returning unrelated genres', () => {
  const result = buildSurprisePool({
    localItems: LOCAL_SAMPLE,
    onlineItems: ONLINE_SAMPLE,
    themes: ['comedy', 'scifi'],
    excludeWatched: true,
    seed: 42,
  })
  const titles = result.map((r) => r.title)
  assert.ok(titles.includes('Interestelar'))
  assert.ok(titles.includes('Superbad'))
  assert.ok(titles.includes('Duna: Parte 2'))
  assert.ok(titles.includes('Se Beber, Não Case'))
  assert.ok(!titles.includes('Invocação do Mal'))
})

test('buildSurprisePool respects isKids and excludeWatched', () => {
  const result = buildSurprisePool({
    localItems: LOCAL_SAMPLE,
    onlineItems: ONLINE_SAMPLE,
    isKids: true,
    excludeWatched: true,
    seed: 10,
  })
  const titles = result.map((r) => r.title)
  assert.ok(!titles.includes('Invocação do Mal'))
  assert.ok(!titles.includes('Mad Max'))
})

test('SURPRISE_THEMES contains at least 6 distinct themes', () => {
  assert.ok(SURPRISE_THEMES.length >= 6)
})

test('buildSurprisePool filters by era (recent, 2000s, classic)', () => {
  const recent = buildSurprisePool({ localItems: LOCAL_SAMPLE, era: 'recent', excludeWatched: false, seed: 1 })
  assert.equal(recent.length, 0)

  const twoThousands = buildSurprisePool({ localItems: LOCAL_SAMPLE, era: '2000s', excludeWatched: false, seed: 1 })
  assert.ok(twoThousands.some((item) => item.title === 'Interestelar'))
  assert.ok(twoThousands.some((item) => item.title === 'Superbad'))
})

test('buildSurprisePool matches Portuguese queries against translated name and originalName', () => {
  const pool = [
    { id: 'tt1375666', type: 'movie', name: 'A Origem', originalName: 'Inception', genres: ['Sci-Fi'], poster: '/o.jpg' },
    { id: 'tt4633694', type: 'movie', name: 'Homem-Aranha: No Aranhaverso', originalName: 'Spider-Man: Into the Spider-Verse', genres: ['Animation'], poster: '/s.jpg' },
  ]
  const resPt = buildSurprisePool({ localItems: [], onlineItems: pool, query: 'origem', scope: 'online', seed: 1 })
  assert.equal(resPt.length, 1)
  assert.equal(resPt[0].title, 'A Origem')

  const resOrig = buildSurprisePool({ localItems: [], onlineItems: pool, query: 'spider verse', scope: 'online', seed: 1 })
  assert.equal(resOrig.length, 1)
  assert.equal(resOrig[0].title, 'Homem-Aranha: No Aranhaverso')
})

test('expandDiscoveryQuery maps Natal to christmas and holiday synonyms', () => {
  const expanded = expandDiscoveryQuery('Natal')
  assert.equal(expanded.primaryEnQuery, 'christmas')
  assert.equal(expanded.isTopicQuery, true)
  assert.ok(expanded.expandedTerms.includes('christmas'))
  assert.ok(expanded.expandedTerms.includes('holiday'))
})

test('buildSurprisePool excludes substring false positives like Natalia and unrelated dramas when searching Natal', () => {
  const pool = [
    { id: 'tt1', type: 'movie', name: 'Natalia', genres: ['Drama', 'Romance'], poster: '/n.jpg', _fromQuerySearch: true },
    { id: 'tt2', type: 'movie', name: 'O guarda-costas', genres: ['Romance', 'Drama'], description: 'A skilled bodyguard.', poster: '/g.jpg' },
    { id: 'tt3', type: 'movie', name: 'O Feriado', originalName: 'The Holiday', genres: ['Comedy', 'Romance'], description: 'Two women swap homes for Christmas.', poster: '/h.jpg', _fromQuerySearch: true },
    { id: 'tt4', type: 'movie', name: 'Uma Segunda Chance para Amar', originalName: 'Last Christmas', genres: ['Comedy', 'Romance'], poster: '/lc.jpg', _fromQuerySearch: true },
  ]
  const res = buildSurprisePool({
    localItems: [],
    onlineItems: pool,
    themes: ['romance'],
    query: 'Natal',
    scope: 'online',
    seed: 7,
  })
  const titles = res.map((r) => r.title)
  assert.ok(titles.includes('O Feriado'))
  assert.ok(titles.includes('Uma Segunda Chance para Amar'))
  assert.ok(!titles.includes('Natalia'))
  assert.ok(!titles.includes('O guarda-costas'))
})

test('buildSurprisePool ranks higher imdbRating and profileAffinityGenres within matching theme', () => {
  const pool = [
    { id: 'tt10', type: 'movie', name: 'Filme Comum', genres: ['Comedy'], imdbRating: 5.5, poster: '/1.jpg' },
    { id: 'tt11', type: 'movie', name: 'Comédia Aclamada Sci-Fi', genres: ['Comedy', 'Sci-Fi'], imdbRating: 8.4, description: 'Excelente comédia.', poster: '/2.jpg' },
  ]
  const res = buildSurprisePool({
    localItems: [],
    onlineItems: pool,
    themes: ['comedy'],
    profileAffinityGenres: ['Sci-Fi'],
    scope: 'online',
    seed: 3,
  })
  assert.equal(res[0].title, 'Comédia Aclamada Sci-Fi')
})

test('buildSurprisePool filters out family Christmas movies when Terror & Suspense is selected with Natal', () => {
  const pool = [
    { id: 'tt-grinch', type: 'movie', name: 'Como o Grinch Roubou o Natal', originalName: 'How the Grinch Stole Christmas', genres: ['Comedy', 'Family', 'Fantasy'], poster: '/grinch.jpg', _fromQuerySearch: true },
    { id: 'tt-krampus', type: 'movie', name: 'Krampus', originalName: 'Krampus', genres: ['Horror', 'Comedy', 'Fantasy'], description: 'Christmas demon terrorizes a family.', poster: '/krampus.jpg', _fromCombinedSearch: true },
    { id: 'tt-chs', type: 'movie', name: 'A Christmas Horror Story', genres: ['Horror'], poster: '/chs.jpg', _fromCombinedSearch: true },
    { id: 'tt-plain', type: 'movie', name: 'Um Natal em Família', originalName: 'A Family Christmas', genres: ['Drama'], poster: '/fam.jpg', _fromQuerySearch: true },
  ]
  const res = buildSurprisePool({
    localItems: [],
    onlineItems: pool,
    themes: ['horror'],
    query: 'Natal',
    scope: 'online',
    seed: 1,
  })
  const titles = res.map((r) => r.title)
  assert.ok(titles.includes('Krampus'))
  assert.ok(titles.includes('A Christmas Horror Story'))
  assert.ok(!titles.includes('Como o Grinch Roubou o Natal'))
})

test('parseRuntimeMinutes handles common runtime labels', async () => {
  const { parseRuntimeMinutes } = await import('../../scripts/discover-surprise.mjs')
  assert.equal(parseRuntimeMinutes('98 min'), 98)
  assert.equal(parseRuntimeMinutes('1h 38min'), 98)
  assert.equal(parseRuntimeMinutes('2h'), 120)
  assert.equal(parseRuntimeMinutes(95), 95)
  assert.equal(parseRuntimeMinutes(null), 0)
  assert.equal(parseRuntimeMinutes('sem dado'), 0)
})

test('buildSurprisePool honors minRating and maxDurationMin', () => {
  const online = [
    { id: 'tt1', type: 'movie', name: 'Longo e nota alta', genres: ['Action'], poster: '/a.jpg', imdbRating: 8.4, runtime: '2h 30min', addonName: 'Cinemeta' },
    { id: 'tt2', type: 'movie', name: 'Curto e nota media', genres: ['Action'], poster: '/b.jpg', imdbRating: 6.1, runtime: '95 min', addonName: 'Cinemeta' },
    { id: 'tt3', type: 'movie', name: 'Curto e nota alta', genres: ['Action'], poster: '/c.jpg', imdbRating: 7.9, runtime: '1h 40min', addonName: 'Cinemeta' },
  ]
  const byRating = buildSurprisePool({ onlineItems: online, themes: [], scope: 'online', minRating: 7 })
  assert.deepEqual(byRating.map((i) => i.id).sort(), ['tt1', 'tt3'])

  const byDuration = buildSurprisePool({ onlineItems: online, themes: [], scope: 'online', maxDurationMin: 120 })
  assert.deepEqual(byDuration.map((i) => i.id).sort(), ['tt2', 'tt3'])

  const both = buildSurprisePool({ onlineItems: online, themes: [], scope: 'online', minRating: 7, maxDurationMin: 120 })
  assert.deepEqual(both.map((i) => i.id), ['tt3'])
})
