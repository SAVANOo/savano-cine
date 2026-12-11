import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProfileRecommendations } from '../../scripts/recommendations-engine.mjs'

const LOCAL_POOL = [
  {
    id: 'l1',
    title: 'Interestelar',
    kind: 'Filme',
    year: 2014,
    genres: ['Sci-Fi', 'Drama'],
    overview: 'Astronautas viajam por um buraco de minhoca no espaco.',
    artwork: { posterUrl: '/p1.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
  {
    id: 'l2',
    title: 'Invocação do Mal',
    kind: 'Filme',
    year: 2013,
    genres: ['Horror', 'Thriller'],
    overview: 'Investigadores paranormais enfrentam uma entidade demoníaca.',
    artwork: { posterUrl: '/p2.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
  {
    id: 'l3',
    title: 'Comédia Romântica Qualquer',
    kind: 'Filme',
    year: 2019,
    genres: ['Romance', 'Comedy'],
    overview: 'Um casal se reencontra em Paris.',
    artwork: { posterUrl: '/p3.jpg' },
    sourceStatus: 'online',
    progress: 0,
  },
]

const ONLINE_POOL = [
  {
    id: 'tt1',
    type: 'movie',
    name: 'A Chegada',
    releaseInfo: '2016',
    genres: ['Sci-Fi', 'Drama'],
    description: 'Linguista tenta se comunicar com naves alienigenas.',
    imdbRating: 7.9,
    poster: '/o1.jpg',
    addonName: 'Cinemeta',
  },
  {
    id: 'tt2',
    type: 'movie',
    name: 'Interestelar',
    releaseInfo: '2014',
    genres: ['Sci-Fi', 'Drama'],
    description: 'Viagem espacial.',
    imdbRating: 8.7,
    poster: '/o2.jpg',
    addonName: 'Cinemeta',
  },
  {
    id: 'tt3',
    type: 'movie',
    name: 'O Grande Truque',
    releaseInfo: '2006',
    genres: ['Mystery', 'Thriller'],
    description: 'Ilusionistas rivais em Londres.',
    imdbRating: 8.5,
    poster: '/o3.jpg',
    addonName: 'Cinemeta',
  },
]

test('buildProfileRecommendations prioritizes high-rated genres and penalizes low-rated genres', () => {
  const res = buildProfileRecommendations({
    localItems: LOCAL_POOL,
    onlineItems: ONLINE_POOL,
    profileSignals: {
      ratedItems: [
        { genres: ['Sci-Fi', 'Drama'], year: 2014, overview: 'viagem espacial', score: 10 },
        { genres: ['Horror'], year: 2013, overview: 'demonio paranormal', score: 2 },
      ],
    },
    seed: 123,
    limit: 6,
  })
  const topTitles = res.slice(0, 3).map((r) => r.title)
  assert.ok(topTitles.includes('Interestelar'))
  assert.ok(topTitles.includes('A Chegada'))
  const scifiIdx = res.findIndex((r) => r.title === 'Interestelar')
  const horrorIdx = res.findIndex((r) => r.title === 'Invocação do Mal')
  assert.ok(scifiIdx < horrorIdx)
})

test('buildProfileRecommendations boosts community social recommendations and marks local availability', () => {
  const res = buildProfileRecommendations({
    localItems: LOCAL_POOL,
    onlineItems: ONLINE_POOL,
    profileSignals: {
      socialRecommendedTitles: ['O Grande Truque'],
    },
    seed: 1,
    limit: 6,
  })
  const prestige = res.find((r) => r.title === 'O Grande Truque')
  assert.ok(prestige)
  assert.equal(prestige.reason, 'Indicado na Comunidade')

  const onlineInterstellar = res.find((r) => r.source === 'online' && r.title === 'Interestelar')
  assert.ok(onlineInterstellar)
  assert.equal(onlineInterstellar.isLocalAvailable, true)
})

test('buildProfileRecommendations enforces MMR diversity and Kids safety', () => {
  const manySame = Array.from({ length: 8 }, (_, idx) => ({
    id: `tt-f-${idx}`,
    type: 'movie',
    name: `Ação Extrema ${idx + 1}`,
    releaseInfo: '2022',
    genres: ['Action', 'Thriller'],
    imdbRating: 8.0,
    poster: `/f${idx}.jpg`,
  }))
  const diverse = {
    id: 'tt-div',
    type: 'series',
    name: 'Animação Premiada',
    releaseInfo: '2023',
    genres: ['Animation', 'Comedy'],
    imdbRating: 8.5,
    poster: '/anim.jpg',
  }
  const res = buildProfileRecommendations({
    localItems: LOCAL_POOL,
    onlineItems: [...manySame, diverse],
    profileSignals: {
      ratedItems: [{ genres: ['Action'], year: 2022, score: 9 }],
    },
    isKids: true,
    seed: 5,
    limit: 5,
  })
  assert.ok(!res.some((r) => r.title === 'Invocação do Mal'))
  assert.ok(res.some((r) => r.title === 'Animação Premiada'))
})
