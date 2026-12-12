import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { computeOpenSubtitlesHash } from '../../scripts/opensubtitles-hash.mjs'

test('computeOpenSubtitlesHash returns null for small or missing files', () => {
  assert.equal(computeOpenSubtitlesHash(path.join(tmpdir(), 'does-not-exist-xyz.mkv')), null)
  const dir = mkdtempSync(path.join(tmpdir(), 'sc-hash-'))
  try {
    const small = path.join(dir, 'small.bin')
    writeFileSync(small, Buffer.alloc(1024))
    assert.equal(computeOpenSubtitlesHash(small), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('computeOpenSubtitlesHash is deterministic and size-aware for large files', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sc-hash-'))
  try {
    const file = path.join(dir, 'movie.bin')
    writeFileSync(file, Buffer.alloc(200_000, 7))
    const first = computeOpenSubtitlesHash(file)
    const second = computeOpenSubtitlesHash(file)
    assert.ok(first)
    assert.equal(first.hash, second.hash)
    assert.equal(first.size, 200_000)
    assert.match(first.hash, /^[0-9a-f]{16}$/)

    const other = path.join(dir, 'movie2.bin')
    writeFileSync(other, Buffer.alloc(200_000, 9))
    const third = computeOpenSubtitlesHash(other)
    assert.ok(third)
    assert.notEqual(first.hash, third.hash)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
