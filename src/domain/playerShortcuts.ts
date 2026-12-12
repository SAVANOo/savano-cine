export type PlayerShortcuts = {
  playPause: string
  seekBack: string
  seekForward: string
  toggleSub: string
  toggleMute: string
  nextEp: string
  fullscreen: string
}

export const DEFAULT_PLAYER_SHORTCUTS: PlayerShortcuts = {
  playPause: 'k',
  seekBack: 'arrowleft',
  seekForward: 'arrowright',
  toggleSub: 'c',
  toggleMute: 'm',
  nextEp: 'n',
  fullscreen: 'f',
}

export const PLAYER_SHORTCUT_LABELS: Record<keyof PlayerShortcuts, string> = {
  playPause: 'Play / Pausar',
  seekBack: 'Voltar 10s',
  seekForward: 'Avançar 10s',
  toggleSub: 'Idioma e legendas',
  toggleMute: 'Silenciar',
  nextEp: 'Próximo episódio',
  fullscreen: 'Tela cheia',
}

const STORAGE_PREFIX = 'savano-cine-shortcuts'

/** Load the per-profile shortcut map merged over the defaults. */
export function loadPlayerShortcuts(profileId: string): PlayerShortcuts {
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}:${profileId}`) || '{}')
    return { ...DEFAULT_PLAYER_SHORTCUTS, ...saved }
  } catch {
    return DEFAULT_PLAYER_SHORTCUTS
  }
}

/** Persist the per-profile shortcut map. */
export function savePlayerShortcuts(profileId: string, shortcuts: PlayerShortcuts): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}:${profileId}`, JSON.stringify(shortcuts))
  } catch {
    // ignore storage errors
  }
}

/** Human-friendly label for a keyboard event key. */
export function formatShortcutKey(key: string): string {
  const normalized = key.toLowerCase()
  if (normalized === 'arrowleft') return '←'
  if (normalized === 'arrowright') return '→'
  if (normalized === 'arrowup') return '↑'
  if (normalized === 'arrowdown') return '↓'
  if (normalized === ' ') return 'Espaço'
  if (normalized === 'escape') return 'Esc'
  return normalized.toUpperCase()
}
