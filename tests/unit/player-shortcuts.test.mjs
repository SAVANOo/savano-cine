import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_PLAYER_SHORTCUTS,
  formatShortcutKey,
  loadPlayerShortcuts,
  savePlayerShortcuts,
} from '../../src/domain/playerShortcuts.ts'

test('formatShortcutKey renders friendly labels', () => {
  assert.equal(formatShortcutKey('arrowleft'), '←')
  assert.equal(formatShortcutKey('ArrowRight'), '→')
  assert.equal(formatShortcutKey(' '), 'Espaço')
  assert.equal(formatShortcutKey('k'), 'K')
})

test('loadPlayerShortcuts merges saved values over defaults', () => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  }
  assert.deepEqual(loadPlayerShortcuts('p1'), DEFAULT_PLAYER_SHORTCUTS)

  savePlayerShortcuts('p1', { ...DEFAULT_PLAYER_SHORTCUTS, playPause: 'p' })
  assert.equal(loadPlayerShortcuts('p1').playPause, 'p')
  assert.equal(loadPlayerShortcuts('p1').toggleMute, 'm')

  delete globalThis.localStorage
})
