import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  artworkCacheFilename,
  pruneArtworkCache,
  readCachedArtwork,
  storeArtwork,
} from '../../scripts/artwork-cache.mjs'

function makeRoot() {
  return mkdtempSync(path.join(tmpdir(), 'sc-artwork-'))
}

test('artworkCacheFilename is deterministic and host-agnostic between URLs', () => {
  const a = artworkCacheFilename('https://cdn.example.com/a/poster.jpg?x=1')
  const b = artworkCacheFilename('https://cdn.example.com/a/poster.jpg?x=1')
  const c = artworkCacheFilename('https://cdn.example.com/a/poster.webp?x=1')
  assert.equal(a, b)
  assert.notEqual(a, c)
  assert.match(a, /^[0-9a-f]{32}\.jpg$/)
  assert.match(c, /^[0-9a-f]{32}\.webp$/)
})

test('storeArtwork then readCachedArtwork returns the cached file and respects TTL', () => {
  const root = makeRoot()
  try {
    const url = 'https://cdn.example.com/poster.png'
    assert.equal(readCachedArtwork(root, url), null)
    const stored = storeArtwork(root, url, Buffer.from('fake-image'))
    assert.ok(existsSync(stored))
    assert.equal(readCachedArtwork(root, url), stored)
    // Expire the entry by moving its mtime far into the past.
    const past = new Date(Date.now() - 1000 * 60 * 60 * 24 * 60)
    utimesSync(stored, past, past)
    assert.equal(readCachedArtwork(root, url, { ttlMs: 1000 }), null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('pruneArtworkCache evicts least-recently-used files above the byte budget', () => {
  const root = makeRoot()
  try {
    const first = storeArtwork(root, 'https://cdn.example.com/1.jpg', Buffer.alloc(1024, 1))
    const second = storeArtwork(root, 'https://cdn.example.com/2.jpg', Buffer.alloc(1024, 2))
    const third = storeArtwork(root, 'https://cdn.example.com/3.jpg', Buffer.alloc(1024, 3))
    const old = new Date(Date.now() - 1000 * 60 * 60)
    const mid = new Date(Date.now() - 1000 * 60 * 30)
    utimesSync(first, old, old)
    utimesSync(second, mid, mid)
    pruneArtworkCache(root, { maxBytes: 2200 })
    const remaining = readdirSync(path.join(root, 'data', 'artwork-cache'))
    assert.equal(remaining.includes(path.basename(first)), false)
    assert.equal(remaining.includes(path.basename(third)), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('proxiedArtwork only proxies absolute external URLs', async () => {
  const { proxiedArtwork } = await import('../../src/domain/artworkProxy.ts')
  assert.equal(proxiedArtwork(undefined), undefined)
  assert.equal(proxiedArtwork('/data/artwork/x.jpg'), '/data/artwork/x.jpg')
  assert.equal(
    proxiedArtwork('https://image.tmdb.org/t/p/w500/a.jpg'),
    `/api/artwork-proxy?url=${encodeURIComponent('https://image.tmdb.org/t/p/w500/a.jpg')}`,
  )
})
