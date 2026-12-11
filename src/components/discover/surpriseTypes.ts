import type { AddonMetaSummary } from '../../domain/addonTypes'
import type { LibraryItem } from '../../domain/catalog'

export type SurpriseCandidate = {
  key: string
  source: 'local' | 'online'
  id: string
  kind: 'movie' | 'series'
  title: string
  year: string | number | null
  poster: string | null
  overview: string
  genres: string[]
  rating: number | null
  addonName: string
  localItem?: LibraryItem
  onlineItem?: AddonMetaSummary
}

export type ThemeChip = {
  id: string
  label: string
  genres: string[]
  accentDot: string
}

export const THEME_CHIPS: ThemeChip[] = [
  { id: 'action', label: 'Adrenalina & Ação', genres: ['Action', 'Adventure', 'Thriller', 'War'], accentDot: '#f59e0b' },
  { id: 'comedy', label: 'Comédia & Leveza', genres: ['Comedy', 'Animation', 'Family'], accentDot: '#a3e635' },
  { id: 'romance', label: 'Romance & Emoção', genres: ['Drama', 'Romance', 'Music'], accentDot: '#f43f5e' },
  { id: 'scifi', label: 'Ficção & Futuro', genres: ['Science Fiction', 'Sci-Fi', 'Fantasy', 'Mystery'], accentDot: '#38bdf8' },
  { id: 'horror', label: 'Terror & Suspense', genres: ['Horror', 'Crime', 'Thriller', 'Mystery'], accentDot: '#ef4444' },
  { id: 'plot-twist', label: 'Plot Twist & Enigmas', genres: ['Mystery', 'Thriller', 'Crime'], accentDot: '#e879f9' },
  { id: 'time-travel', label: 'Viagem no Tempo', genres: ['Science Fiction', 'Fantasy', 'Adventure'], accentDot: '#22d3ee' },
  { id: 'martial-arts', label: 'Artes Marciais', genres: ['Action'], accentDot: '#fb923c' },
]

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Fires cinema-themed confetti respecting prefers-reduced-motion. */
export async function fireCinemaConfetti(): Promise<void> {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  try {
    const mod = await import('canvas-confetti')
    const confetti = mod.default
    const isMomolada = document.documentElement.getAttribute('data-theme') === 'momolada'
    const colors = isMomolada
      ? ['#e11d74', '#f472b6', '#fbbf24', '#ffffff']
      : ['#f59e0b', '#fbbf24', '#fafaf9', '#d97706']
    void confetti({
      particleCount: 48,
      spread: 68,
      origin: { y: 0.62 },
      colors,
      disableForReducedMotion: true,
    })
  } catch {
    // ignore confetti errors in headless environments
  }
}
