import assert from 'node:assert/strict'
import test from 'node:test'
import {
  findNextEpisode,
  getRelatedItems,
  resolvePlayableMedia,
  translateGenre,
} from '../../src/domain/uiHelpers.ts'
import { classifyStreamLanguage, extractStreamLanguages, matchesPreferredSourceLanguage } from '../../src/domain/streamLanguages.ts'
import { findActiveCueText, parseWebVtt } from '../../src/domain/vttParser.ts'

test('translateGenre translates English genres to Portuguese', () => {
  assert.equal(translateGenre('Animation'), 'Animação')
  assert.equal(translateGenre('Science-Fiction'), 'Ficção Científica')
  assert.equal(translateGenre('Drama'), 'Drama')
})

test('resolvePlayableMedia and findNextEpisode resolve series sequentially', () => {
  const show = {
    id: 'show-test',
    title: 'Teste',
    kind: 'Série',
    meta: '1 temporada',
    detail: 'Teste',
    posterClass: 'poster-default',
    artwork: { source: 'none', verified: false },
    seasons: [
      {
        number: 1,
        episodes: [
          { id: 'e1', season: 1, number: 1, title: 'Ep 1', filename: 'e1.mp4', duration: '22m', subtitles: [], mediaId: 'm1', mediaUrl: '/api/media/m1' },
          { id: 'e2', season: 1, number: 2, title: 'Ep 2', filename: 'e2.mp4', duration: '22m', subtitles: [], mediaId: 'm2', mediaUrl: '/api/media/m2' },
        ],
      },
    ],
  }
  const first = resolvePlayableMedia(show)
  assert.equal(first?.mediaId, 'm1')
  assert.equal(first?.nextEpisode?.mediaId, 'm2')
  assert.equal(findNextEpisode(show, 'm2'), undefined)
})

test('getRelatedItems ranks shared genres higher', () => {
  const target = {
    id: 'a',
    title: 'A',
    kind: 'Filme',
    meta: 'MKV',
    detail: 'a.mkv',
    genres: ['Action', 'Comedy'],
    posterClass: 'poster-default',
    artwork: { source: 'none', verified: false },
  }
  const match = { ...target, id: 'b', title: 'B', genres: ['Action', 'Comedy'] }
  const partial = { ...target, id: 'c', title: 'C', genres: ['Drama'] }
  const related = getRelatedItems(target, [partial, match])
  assert.equal(related[0]?.id, 'b')
})

test('extractStreamLanguages detects PT-BR, Dublado, Dual Audio and foreign flags', () => {
  assert.deepEqual(
    extractStreamLanguages('Filme 1080p PT-BR Dublado Dual Audio'),
    ['🇧🇷 PT-BR', '🇧🇷 Dublado', '🔊 Dual Áudio'],
  )
  assert.deepEqual(
    extractStreamLanguages('Iron Man 2008 Rutracker ENG RUS'),
    ['🇺🇸 ENG', '🇷🇺 RUS'],
  )
  const rusDub = extractStreamLanguages('The Matrix [1999 WEB-DL 2160p] Dub + Original (Eng) + Sub (Rus Eng)')
  assert.equal(rusDub.includes('🇧🇷 Dublado'), false)
  assert.equal(rusDub.includes('🇷🇺 RUS'), true)
})

test('classifyStreamLanguage and matchesPreferredSourceLanguage segregate languages accurately', () => {
  assert.equal(
    classifyStreamLanguage({
      addonName: 'TorrentsDB',
      addonLanguage: 'multi',
      name: 'TorrentsDB 2160p',
      title: 'The Matrix [1999] Dub + Original (Eng) + Sub (Rus Eng)',
    }),
    'other',
  )
  assert.equal(
    classifyStreamLanguage({
      addonName: 'FenixFlix',
      addonLanguage: 'pt-br',
      name: 'FenixFlix 4K',
      title: 'Homem-Aranha 🇧🇷 Dublado',
    }),
    'pt-br',
  )
  assert.equal(
    classifyStreamLanguage({
      addonName: 'King Cine',
      addonLanguage: 'pt-br',
      name: 'King Cine 1080p',
      title: 'Homem-Aranha Legendado',
    }),
    'pt-sub',
  )
  assert.equal(
    classifyStreamLanguage({
      addonName: 'Peerflix',
      addonLanguage: 'es',
      name: 'Peerflix 4K',
      title: 'Matrix Castellano',
    }),
    'es',
  )
  assert.equal(matchesPreferredSourceLanguage('pt-br', 'pt-br'), true)
  assert.equal(matchesPreferredSourceLanguage('pt-sub', 'pt-br'), false)
  assert.equal(matchesPreferredSourceLanguage('pt-sub', 'pt-any'), true)
  assert.equal(matchesPreferredSourceLanguage('other', 'pt-any'), false)
})

test('parseWebVtt and findActiveCueText parse cues and match timestamps for dual subtitles', () => {
  const sample = `WEBVTT

00:00:01.000 --> 00:00:04.500
<i>Olá mundo</i>

00:00:05.000 --> 00:00:08.000
Привет мир
`
  const cues = parseWebVtt(sample)
  assert.equal(cues.length, 2)
  assert.equal(findActiveCueText(cues, 2.5), 'Olá mundo')
  assert.equal(findActiveCueText(cues, 6.2), 'Привет мир')
  assert.equal(findActiveCueText(cues, 10), '')

  const assSample = `WEBVTT

00:00:01.000 --> 00:00:03.000
{\\an8}{\\pos(320,50)}Texto limpo
`
  const assCues = parseWebVtt(assSample)
  assert.equal(assCues[0]?.text, 'Texto limpo')
})
