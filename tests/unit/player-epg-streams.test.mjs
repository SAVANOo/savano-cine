import assert from 'node:assert/strict'
import test from 'node:test'
import { extractEpgNowNext } from '../../src/domain/epgHelper.ts'
import { parseSizeToBytes, sortAddonStreams } from '../../src/domain/streamLanguages.ts'

test('parseSizeToBytes parses GB, MB, GiB with comma or dot', () => {
  assert.equal(parseSizeToBytes('1.5 GB'), Math.round(1.5 * 1024 ** 3))
  assert.equal(parseSizeToBytes('850 MB'), Math.round(850 * 1024 ** 2))
  assert.equal(parseSizeToBytes('2,4 GiB'), Math.round(2.4 * 1024 ** 3))
  assert.equal(parseSizeToBytes('invalid'), 0)
  assert.equal(parseSizeToBytes(null), 0)
})

test('sortAddonStreams sorts by seeds, smallest, largest, and recommended', () => {
  const streams = [
    { id: 'a', seeders: 10, sizeLabel: '4.0 GB', score: 100 },
    { id: 'b', seeders: 50, sizeLabel: '1.2 GB', score: 80 },
    { id: 'c', seeders: 5, sizeLabel: '900 MB', score: 90 },
  ]
  assert.deepEqual(
    sortAddonStreams(streams, 'seeds', (s) => s.score).map((s) => s.id),
    ['b', 'a', 'c'],
  )
  assert.deepEqual(
    sortAddonStreams(streams, 'smallest', (s) => s.score).map((s) => s.id),
    ['c', 'b', 'a'],
  )
  assert.deepEqual(
    sortAddonStreams(streams, 'largest', (s) => s.score).map((s) => s.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    sortAddonStreams(streams, 'recommended', (s) => s.score).map((s) => s.id),
    ['a', 'c', 'b'],
  )
})

test('extractEpgNowNext resolves scheduled videos and text fallback schedule', () => {
  const base = Date.UTC(2026, 11, 11, 20, 0, 0)
  const resVideos = extractEpgNowNext(
    {
      videos: [
        { title: 'Jornal da Noite', released: new Date(base - 15 * 60_000).toISOString() },
        { title: 'Filme de Sexta', released: new Date(base + 30 * 60_000).toISOString() },
      ],
    },
    base,
  )
  assert.equal(resVideos.now?.title, 'Jornal da Noite')
  assert.equal(resVideos.next?.title, 'Filme de Sexta')

  const noon = new Date(2026, 11, 11, 14, 30, 0).getTime()
  const resDesc = extractEpgNowNext(
    {
      description: '14:00 - Desenhos Clássicos\n15:00 - Sessão Tarde',
    },
    noon,
  )
  assert.equal(resDesc.now?.title, 'Desenhos Clássicos')
  assert.equal(resDesc.now?.timeLabel, '14:00')
  assert.equal(resDesc.next?.title, 'Sessão Tarde')
})
