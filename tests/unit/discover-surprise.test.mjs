import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSurprisePool, SURPRISE_THEMES } from '../../scripts/discover-surprise.mjs'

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
