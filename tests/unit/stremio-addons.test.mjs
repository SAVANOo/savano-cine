import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import {
  deleteStremioAddon,
  ensureStremioAddonsTable,
  fetchAddonCatalog,
  fetchAddonMeta,
  installStremioAddon,
  listStremioAddons,
  localizeMetasTitlesToPtBr,
  normalizeManifestUrl,
  queryAddonStreams,
  queryAddonSubtitles,
  setStremioAddonEnabled,
  updateStremioAddon,
} from '../../scripts/stremio-addons.mjs'
import { getTorrentCacheStats, getTorrentLimits, getTorrentStatus, isValidInfoHash } from '../../scripts/torrent-stream.mjs'

test('normalizeManifestUrl validates HTTP/HTTPS, extracts share links, and blocks private SSRF hosts', () => {
  assert.throws(() => normalizeManifestUrl('file:///etc/passwd'))
  assert.throws(() => normalizeManifestUrl('not-a-url'))
  assert.throws(() => normalizeManifestUrl('http://169.254.169.254/manifest.json'))
  assert.throws(() => normalizeManifestUrl('http://192.168.1.10/manifest.json'))
  const normalized = normalizeManifestUrl('https://example.com/addon/')
  assert.equal(normalized.manifestUrl, 'https://example.com/addon/manifest.json')
  assert.equal(normalized.baseUrl, 'https://example.com/addon')
  const stremioProto = normalizeManifestUrl('stremio://v3-cinemeta.strem.io/manifest.json')
  assert.equal(stremioProto.manifestUrl, 'https://v3-cinemeta.strem.io/manifest.json')
  const shareUrl = normalizeManifestUrl(
    'https://app.strem.io/shell-v4.4/#/addons/community/all?addon=https%3A%2F%2Fanime-kitsu.strem.fun%2Fmanifest.json',
  )
  assert.equal(shareUrl.manifestUrl, 'https://anime-kitsu.strem.fun/manifest.json')
})

test('isValidInfoHash, getTorrentStatus, and cache stats validate infoHashes and defaults', async () => {
  assert.equal(isValidInfoHash('0123456789abcdef0123456789abcdef01234567'), true)
  assert.equal(isValidInfoHash('../bad-hash'), false)
  const status = await getTorrentStatus('0123456789abcdef0123456789abcdef01234567')
  assert.equal(status?.active, false)
  assert.equal(status?.numPeers, 0)
  const limits = getTorrentLimits()
  assert.equal(limits.cacheMaxGb >= 1, true)
  const cacheStats = getTorrentCacheStats()
  assert.equal(typeof cacheStats.usedBytes, 'number')
})

test('Stremio addon lifecycle: install, catalog, meta, streams, subtitles, toggle and delete', async () => {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/manifest.json') {
      res.end(
        JSON.stringify({
          id: 'org.savano.mock',
          name: 'Mock Stremio Addon',
          version: '1.2.3',
          description: 'Addon de teste local',
          types: ['movie', 'series'],
          resources: ['catalog', 'meta', 'stream', 'subtitles'],
          catalogs: [{ type: 'movie', id: 'top', name: 'Populares' }],
        }),
      )
      return
    }
    if (req.url === '/catalog/movie/top.json') {
      res.end(
        JSON.stringify({
          metas: [
            {
              id: 'tt0001',
              type: 'movie',
              name: 'Filme Teste',
              releaseInfo: '2025',
              genres: ['Ação'],
            },
          ],
        }),
      )
      return
    }
    if (req.url === '/meta/movie/tt0001.json') {
      res.end(
        JSON.stringify({
          meta: {
            id: 'tt0001',
            type: 'movie',
            name: 'Filme Teste',
            description: 'Sinopse em português',
          },
        }),
      )
      return
    }
    if (req.url === '/stream/movie/tt0001.json') {
      res.end(
        JSON.stringify({
          streams: [
            {
              name: '1080p MP4',
              title: 'Stream direto HTTP',
              url: 'https://cdn.example.com/filme.mp4',
            },
            {
              name: 'LivePix',
              title: 'Apoie o canal via LivePix',
              externalUrl: 'https://livepix.gg/exemplo',
            },
          ],
        }),
      )
      return
    }
    if (req.url === '/subtitles/movie/tt0001.json') {
      res.end(
        JSON.stringify({
          subtitles: [
            {
              id: 'pt-br',
              lang: 'por',
              url: 'https://cdn.example.com/filme.vtt',
            },
          ],
        }),
      )
      return
    }
    res.statusCode = 404
    res.end('{}')
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`
  const db = new DatabaseSync(':memory:')

  try {
    const installed = await installStremioAddon(db, baseUrl)
    assert.equal(installed.id, 'org.savano.mock')
    assert.equal(listStremioAddons(db).length, 1)

    const catalog = await fetchAddonCatalog(db, 'org.savano.mock', { type: 'movie', catalogId: 'top' })
    assert.equal(catalog.metas.length, 1)
    assert.equal(catalog.metas[0].name, 'Filme Teste')

    const meta = await fetchAddonMeta(db, 'org.savano.mock', { type: 'movie', metaId: 'tt0001' })
    assert.equal(meta.description, 'Sinopse em português')

    const streams = await queryAddonStreams(db, { type: 'movie', id: 'tt0001' })
    assert.equal(streams.length, 1)
    assert.equal(streams[0].isDirectHttp, true)
    assert.equal(streams[0].addonLanguage, 'multi')

    const updatedLang = updateStremioAddon(db, 'org.savano.mock', { languageTag: 'pt-br' })
    assert.equal(updatedLang.languageTag, 'pt-br')
    assert.equal(updatedLang.resolvedLanguage, 'pt-br')

    // TV-only addons must not be queried for movies
    assert.equal((await queryAddonStreams(db, { type: 'tv', id: 'tt0001' })).length, 0)

    const subs = await queryAddonSubtitles(db, { type: 'movie', id: 'tt0001' })
    assert.equal(subs.length, 1)
    assert.equal(subs[0].lang, 'por')

    const disabled = setStremioAddonEnabled(db, 'org.savano.mock', false)
    assert.equal(disabled.enabled, false)
    assert.equal((await queryAddonStreams(db, { type: 'movie', id: 'tt0001' })).length, 0)

    assert.equal(deleteStremioAddon(db, 'org.savano.mock'), true)
    assert.equal(listStremioAddons(db).length, 0)
  } finally {
    db.close()
    await new Promise((resolve) => server.close(resolve))
  }
})

test('localizeMetasTitlesToPtBr resolves cached Portuguese titles from SQLite offline', async () => {
  const db = new DatabaseSync(':memory:')
  ensureStremioAddonsTable(db)
  db.prepare(
    'INSERT INTO stremio_title_cache (cache_key, pt_title, original_title, updated_at) VALUES (?, ?, ?, ?)',
  ).run('movie:tt1375666', 'A Origem', 'Inception', Date.now())

  const localized = await localizeMetasTitlesToPtBr(db, [
    { id: 'tt1375666', type: 'movie', name: 'Inception' },
    { id: 'tt0002', type: 'movie', name: 'Homem-Aranha: No Aranhaverso' },
  ])
  assert.equal(localized[0].name, 'A Origem')
  assert.equal(localized[0].originalName, 'Inception')
  assert.equal(localized[1].name, 'Homem-Aranha: No Aranhaverso')
  db.close()
})
