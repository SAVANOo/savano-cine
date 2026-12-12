import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  loadReferralFeed,
  normalizeReferralFeed,
  readLocalReferralFeed,
} from '../../scripts/addons-referencia.mjs'

const VALID = 'https://cdn.example.com/manifest.json'

test('normalizeReferralFeed keeps valid entries and fills safe defaults', () => {
  const feed = normalizeReferralFeed({
    version: 2,
    updatedAt: '2026-12-12T10:00:00Z',
    addons: [
      { id: 'Cinemeta', name: 'Cinemeta', manifestUrl: VALID, category: 'metadata', language: 'multi', default: true },
      { name: 'Sem categoria', manifestUrl: 'http://exemplo.com/manifest.json' },
    ],
  })
  assert.equal(feed.version, 2)
  assert.equal(feed.updatedAt, '2026-12-12')
  assert.equal(feed.addons.length, 2)
  assert.equal(feed.addons[0].id, 'cinemeta')
  assert.equal(feed.addons[1].category, 'stream')
  assert.equal(feed.addons[1].language, 'multi')
  assert.equal(feed.addons[1].default, false)
})

test('normalizeReferralFeed rejects unsafe protocols, duplicates and empty names', () => {
  const feed = normalizeReferralFeed({
    addons: [
      { name: 'JS', manifestUrl: 'javascript:alert(1)' },
      { name: 'File', manifestUrl: 'file:///etc/passwd' },
      { name: 'Ok', manifestUrl: VALID },
      { name: 'Ok duplicado', manifestUrl: VALID.toUpperCase() },
      { name: '', manifestUrl: 'https://outro.example.com/manifest.json' },
      { name: 'Sem url', manifestUrl: '' },
    ],
  })
  assert.deepEqual(feed.addons.map((a) => a.name), ['Ok'])
})

test('normalizeReferralFeed caps the feed at 40 addons', () => {
  const addons = Array.from({ length: 60 }, (_, i) => ({
    id: `addon-${i}`,
    name: `Addon ${i}`,
    manifestUrl: `https://cdn.example.com/${i}/manifest.json`,
  }))
  assert.equal(normalizeReferralFeed({ addons }).addons.length, 40)
})

test('readLocalReferralFeed reads public/addons-referencia.json and tolerates invalid JSON', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sc-feed-'))
  try {
    mkdirSync(path.join(root, 'public'), { recursive: true })
    writeFileSync(
      path.join(root, 'public', 'addons-referencia.json'),
      JSON.stringify({ version: 1, addons: [{ name: 'A', manifestUrl: VALID }] }),
    )
    assert.equal(readLocalReferralFeed(root).addons.length, 1)

    writeFileSync(path.join(root, 'public', 'addons-referencia.json'), '{invalid')
    assert.deepEqual(readLocalReferralFeed(root).addons, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('loadReferralFeed falls back to the local file when the remote feed is unavailable', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sc-feed-'))
  try {
    mkdirSync(path.join(root, 'public'), { recursive: true })
    writeFileSync(
      path.join(root, 'public', 'addons-referencia.json'),
      JSON.stringify({ version: 1, addons: [{ name: 'Local', manifestUrl: VALID }] }),
    )
    const noRemote = await loadReferralFeed({ projectRoot: root, remoteUrl: '' })
    assert.equal(noRemote.source, 'local')
    assert.equal(noRemote.addons[0].name, 'Local')

    const badRemote = await loadReferralFeed({ projectRoot: root, remoteUrl: 'ftp://example.com/feed.json' })
    assert.equal(badRemote.source, 'local-fallback')
    assert.equal(badRemote.addons[0].name, 'Local')

    const emptyRoot = mkdtempSync(path.join(tmpdir(), 'sc-feed-empty-'))
    const empty = await loadReferralFeed({ projectRoot: emptyRoot, remoteUrl: '' })
    assert.equal(empty.source, 'empty')
    rmSync(emptyRoot, { recursive: true, force: true })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('readLocalReferralFeed merges the owner-only personal feed from data/', async () => {
  const { readPersonalReferralFeed } = await import('../../scripts/addons-referencia.mjs')
  const root = mkdtempSync(path.join(tmpdir(), 'sc-feed-merge-'))
  try {
    mkdirSync(path.join(root, 'public'), { recursive: true })
    mkdirSync(path.join(root, 'data'), { recursive: true })
    writeFileSync(
      path.join(root, 'public', 'addons-referencia.json'),
      JSON.stringify({ version: 1, addons: [{ name: 'Publico', manifestUrl: VALID, default: true }] }),
    )
    assert.equal(readPersonalReferralFeed(root), null)
    assert.equal(readLocalReferralFeed(root).addons.length, 1)

    writeFileSync(
      path.join(root, 'data', 'addons-referencia.local.json'),
      JSON.stringify({
        version: 1,
        addons: [
          { name: 'Pessoal', manifestUrl: 'https://meu.addon/manifest.json' },
          { name: 'Duplicado', manifestUrl: VALID },
        ],
      }),
    )
    const merged = readLocalReferralFeed(root)
    assert.deepEqual(merged.addons.map((a) => a.name), ['Publico', 'Pessoal'])
    assert.equal(merged.addons[1].default, false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
