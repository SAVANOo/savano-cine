import {
  Check,
  ChevronRight,
  Flame,
  Heart,
  Info,
  Layers,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Plus,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import type { OnlineMetaDiscoveryItem } from '../../hooks/useOnlineCatalogDiscovery'
import type { AddonMetaSummary } from '../../domain/addonTypes'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SavanoLoader } from '../ui/SavanoLoader'

type SurpriseCandidate = {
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

type ThemeChip = {
  id: string
  label: string
  genres: string[]
}

const THEME_CHIPS: ThemeChip[] = [
  { id: 'action', label: 'Adrenalina & Ação', genres: ['Action', 'Adventure', 'Thriller', 'War'] },
  { id: 'comedy', label: 'Comédia & Leveza', genres: ['Comedy', 'Animation', 'Family'] },
  { id: 'romance', label: 'Romance & Emoção', genres: ['Drama', 'Romance', 'Music'] },
  { id: 'scifi', label: 'Ficção & Futuro', genres: ['Science Fiction', 'Sci-Fi', 'Fantasy', 'Mystery'] },
  { id: 'horror', label: 'Terror & Suspense', genres: ['Horror', 'Crime', 'Thriller', 'Mystery'] },
  { id: 'plot-twist', label: 'Plot Twist & Enigmas', genres: ['Mystery', 'Thriller', 'Crime'] },
  { id: 'time-travel', label: 'Viagem no Tempo', genres: ['Science Fiction', 'Fantasy', 'Adventure'] },
  { id: 'martial-arts', label: 'Artes Marciais', genres: ['Action'] },
]

type SurprisePickerViewProps = {
  profileId?: string
  localCatalog: LibraryItem[]
  onlineTrending: OnlineMetaDiscoveryItem[]
  onPlayLocal: (item: LibraryItem) => void
  onOpenLocalDetails: (item: LibraryItem) => void
  onOpenOnlineItem: (item: AddonMetaSummary) => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Interactive "Me Surpreenda" discovery studio:
 * - Multi-theme backend discovery (`GET /api/discover/surprise`) with local fallback
 * - 3 tactile modes: Cinema Reel Roulette, Draggable Card Swipe, and 1v1 Tournament
 */
export function SurprisePickerView({
  profileId = '',
  localCatalog,
  onlineTrending,
  onPlayLocal,
  onOpenLocalDetails,
  onOpenOnlineItem,
  onToggleWatchlist,
}: SurprisePickerViewProps) {
  const [selectedThemes, setSelectedThemes] = useState<string[]>([])
  const [promptText, setPromptText] = useState('')
  const [sourceScope, setSourceScope] = useState<'both' | 'local' | 'online'>('both')
  const [kindFilter, setKindFilter] = useState<'all' | 'movie' | 'series'>('all')
  const [eraFilter, setEraFilter] = useState<'all' | 'recent' | '2000s' | 'classic'>('all')
  const [unwatchedOnly, setUnwatchedOnly] = useState(true)
  const [discoveryMode, setDiscoveryMode] = useState<'roulette' | 'swipe' | 'battle'>('roulette')
  const [seed, setSeed] = useState(() => Date.now())

  const [apiItems, setApiItems] = useState<SurpriseCandidate[] | null>(null)
  const [loadingPool, setLoadingPool] = useState(false)

  // Roulette state
  const stageRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null)
  const [winnerCandidate, setWinnerCandidate] = useState<SurpriseCandidate | null>(null)
  const [spinHistory, setSpinHistory] = useState<SurpriseCandidate[]>([])

  // Swipe state
  const [swipeIndex, setSwipeIndex] = useState(0)
  const [likedPicks, setLikedPicks] = useState<SurpriseCandidate[]>([])
  const [dragOffsetX, setDragOffsetX] = useState(0)
  const dragStartRef = useRef<number | null>(null)

  // Battle state
  const [battleRound, setBattleRound] = useState<SurpriseCandidate[]>([])
  const [battleWinners, setBattleWinners] = useState<SurpriseCandidate[]>([])
  const [battleChampion, setBattleChampion] = useState<SurpriseCandidate | null>(null)

  const localMap = useMemo(() => {
    const map = new Map<string, LibraryItem>()
    for (const item of localCatalog) map.set(item.id, item)
    return map
  }, [localCatalog])

  const fetchPool = useCallback(async (nextSeed: number) => {
    setLoadingPool(true)
    const params = new URLSearchParams()
    if (profileId) params.set('profileId', profileId)
    if (selectedThemes.length > 0) params.set('themes', selectedThemes.join(','))
    params.set('kind', kindFilter)
    params.set('scope', sourceScope)
    params.set('era', eraFilter)
    params.set('excludeWatched', unwatchedOnly ? '1' : '0')
    if (promptText.trim().length >= 2) params.set('q', promptText.trim())
    params.set('seed', String(nextSeed))

    try {
      const res = await fetch(`/api/discover/surprise?${params.toString()}`)
      if (!res.ok) throw new Error('API indisponível')
      const data = (await res.json()) as {
        items?: Array<{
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
        }>
      }
      const mapped: SurpriseCandidate[] = (data.items || []).map((item) => ({
        ...item,
        localItem: item.source === 'local' ? localMap.get(item.id) : undefined,
        onlineItem:
          item.source === 'online'
            ? {
                id: item.id,
                type: item.kind,
                name: item.title,
                poster: item.poster,
                description: item.overview || '',
                releaseInfo: item.year ? String(item.year) : null,
              }
            : undefined,
      }))
      setApiItems(mapped)
    } catch {
      setApiItems(null)
    } finally {
      setLoadingPool(false)
    }
  }, [eraFilter, kindFilter, localMap, profileId, promptText, selectedThemes, sourceScope, unwatchedOnly])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPool(seed)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [fetchPool, seed])

  // Client-side fallback when backend API is unavailable
  const fallbackCandidates = useMemo<SurpriseCandidate[]>(() => {
    const targetGenres = new Set(
      THEME_CHIPS.filter((t) => selectedThemes.includes(t.id))
        .flatMap((t) => t.genres)
        .map((g) => g.toLowerCase()),
    )
    const qWords = normalizeText(promptText).split(/\s+/).filter((w) => w.length >= 2)
    const list: SurpriseCandidate[] = []

    if (sourceScope !== 'online') {
      for (const item of localCatalog) {
        if (item.sourceStatus === 'offline') continue
        if (kindFilter === 'movie' && item.kind !== 'Filme') continue
        if (kindFilter === 'series' && item.kind !== 'Série') continue
        if (unwatchedOnly && (item.progress ?? 0) >= 90) continue
        const genres = (item.genres ?? []).map((g) => g.toLowerCase())
        const blob = normalizeText(`${item.title} ${item.overview || ''} ${genres.join(' ')}`)
        if (targetGenres.size > 0 && !genres.some((g) => targetGenres.has(g))) continue
        if (qWords.length > 0 && !qWords.some((w) => blob.includes(w))) continue
        list.push({
          key: `local:${item.id}`,
          source: 'local',
          id: item.id,
          kind: item.kind === 'Série' ? 'series' : 'movie',
          title: item.title,
          year: item.year ?? null,
          poster: item.artwork.posterUrl || item.artwork.bannerUrl || null,
          overview: item.overview || '',
          genres: item.genres ?? [],
          rating: item.rating?.score ?? null,
          addonName: 'Acervo Local',
          localItem: item,
        })
      }
    }

    if (sourceScope !== 'local') {
      for (const item of onlineTrending) {
        const isMovie = item.type === 'movie'
        if (kindFilter === 'movie' && !isMovie) continue
        if (kindFilter === 'series' && isMovie) continue
        const blob = normalizeText(`${item.name} ${item.description || ''}`)
        if (qWords.length > 0 && !qWords.some((w) => blob.includes(w))) continue
        list.push({
          key: `online:${item.type}:${item.id}`,
          source: 'online',
          id: item.id,
          kind: isMovie ? 'movie' : 'series',
          title: item.name,
          year: item.releaseInfo ?? null,
          poster: item.poster ?? null,
          overview: item.description || '',
          genres: [],
          rating: null,
          addonName: item.addonName || 'Online',
          onlineItem: {
            id: item.id,
            type: item.type,
            name: item.name,
            poster: item.poster,
            description: item.description || '',
            releaseInfo: item.releaseInfo,
          },
        })
      }
    }
    return list.slice(0, 24)
  }, [kindFilter, localCatalog, onlineTrending, promptText, selectedThemes, sourceScope, unwatchedOnly])

  const candidates = apiItems !== null ? apiItems : fallbackCandidates

  // Build reel sequence of >= 28 slots for smooth deceleration
  const reelPool = useMemo(() => {
    if (candidates.length === 0) return []
    const expanded: SurpriseCandidate[] = []
    while (expanded.length < 28) {
      expanded.push(...candidates)
    }
    return expanded.slice(0, 32)
  }, [candidates])

  function toggleTheme(id: string) {
    setSelectedThemes((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
    setWinnerCandidate(null)
    setWinnerIndex(null)
  }

  function openCandidate(entry: SurpriseCandidate, mode: 'play' | 'details') {
    if (entry.source === 'local' && entry.localItem) {
      if (mode === 'play') onPlayLocal(entry.localItem)
      else onOpenLocalDetails(entry.localItem)
      return
    }
    if (entry.onlineItem) {
      onOpenOnlineItem(entry.onlineItem)
    }
  }

  function spinRoulette() {
    if (spinning || reelPool.length === 0) return
    const stage = stageRef.current
    const track = trackRef.current
    if (!stage || !track) return

    setSpinning(true)
    setWinnerIndex(null)
    setWinnerCandidate(null)

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    track.style.transition = 'none'
    track.style.transform = 'translateX(0px)'
    void track.offsetWidth

    const minIdx = Math.min(reelPool.length - 4, 16)
    const maxIdx = Math.max(minIdx, reelPool.length - 4)
    const targetIdx = minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1))
    const targetEl = track.querySelector<HTMLElement>(`[data-reel-idx="${targetIdx}"]`)
    if (!targetEl) {
      setSpinning(false)
      return
    }

    const cardCenter = targetEl.offsetLeft + targetEl.offsetWidth / 2
    const stageCenter = stage.clientWidth / 2
    const offset = Math.max(0, cardCenter - stageCenter)

    track.style.transition = reducedMotion ? 'none' : 'transform 1.6s cubic-bezier(0.12, 0.85, 0.18, 1)'
    track.style.transform = `translateX(-${offset}px)`

    window.setTimeout(
      () => {
        const picked = reelPool[targetIdx] ?? null
        setWinnerIndex(targetIdx)
        setWinnerCandidate(picked)
        if (picked) {
          setSpinHistory((prev) => [picked, ...prev.filter((item) => item.key !== picked.key)].slice(0, 6))
        }
        setSpinning(false)
      },
      reducedMotion ? 20 : 1650,
    )
  }

  function startSwipeSession() {
    setSwipeIndex(0)
    setLikedPicks([])
    setDragOffsetX(0)
    setDiscoveryMode('swipe')
  }

  function handleSwipeDecision(liked: boolean) {
    const active = candidates[swipeIndex]
    if (!active) return
    if (liked) {
      setLikedPicks((prev) => (prev.some((p) => p.key === active.key) ? prev : [...prev, active]))
    }
    setDragOffsetX(0)
    setSwipeIndex((prev) => prev + 1)
  }

  useEffect(() => {
    if (discoveryMode !== 'swipe') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        handleSwipeDecision(false)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        handleSwipeDecision(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function startBattle() {
    const pool = [...candidates].sort(() => Math.random() - 0.5).slice(0, 8)
    setBattleChampion(null)
    setBattleWinners([])
    setBattleRound(pool)
    setDiscoveryMode('battle')
  }

  function pickBattleWinner(winner: SurpriseCandidate) {
    const nextWinners = [...battleWinners, winner]
    const remaining = battleRound.slice(2)
    if (remaining.length >= 2) {
      setBattleRound(remaining)
      setBattleWinners(nextWinners)
      return
    }
    const carryOver = remaining.length === 1 ? [...nextWinners, remaining[0]] : nextWinners
    if (carryOver.length === 1) {
      setBattleChampion(carryOver[0])
      setBattleRound([])
      setBattleWinners([])
      return
    }
    setBattleRound(carryOver)
    setBattleWinners([])
  }

  const activeSwipeCard = candidates[swipeIndex] ?? null
  const battleLeft = battleRound[0] ?? null
  const battleRight = battleRound[1] ?? null

  return (
    <section className="flex flex-col gap-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[var(--sc-text-primary)]">
            <Sparkles className="h-6 w-6 text-[var(--sc-accent)]" />
            Me Surpreenda
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--sc-text-secondary)]">
            Combine quantos temas quiser ou pesquise em português para sortear entre seu acervo e os addons.
          </p>
        </div>

        <div className="inline-flex rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-1 gap-1">
          {[
            { id: 'roulette' as const, label: 'Roleta', icon: RotateCw },
            { id: 'swipe' as const, label: 'Swipe', icon: Layers },
            { id: 'battle' as const, label: 'Batalha 1v1', icon: Swords },
          ].map(({ id, label, icon: Icon }) => {
            const active = discoveryMode === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'swipe') startSwipeSession()
                  else if (id === 'battle') startBattle()
                  else setDiscoveryMode('roulette')
                }}
                className={`inline-flex min-h-10 items-center gap-2 rounded-[var(--sc-radius-sm)] px-3.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                    : 'bg-transparent text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Multi-Theme & Filters Studio */}
      <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <span className="text-sm font-semibold text-[var(--sc-text-primary)]">
            Temas de interesse <span className="sc-tabular text-xs font-normal text-[var(--sc-text-muted)]">({selectedThemes.length} selecionado(s))</span>
          </span>
          {selectedThemes.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedThemes([])}
              className="text-xs font-semibold text-[var(--sc-accent)] hover:underline cursor-pointer"
            >
              Limpar temas
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Temas de interesse">
          {THEME_CHIPS.map((theme) => {
            const active = selectedThemes.includes(theme.id)
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleTheme(theme.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-[var(--sc-radius-md)] border px-3.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {theme.label}
              </button>
            )
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--sc-text-muted)]" />
            <input
              type="search"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Busque em português (ex.: Homem-Aranha, A Origem, viagem no tempo, zumbi)"
              className="h-11 w-full rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] pr-3 pl-10 text-sm text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)] focus:border-[var(--sc-accent)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Tipo de título"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | 'movie' | 'series')}
            className="h-11 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs font-semibold text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
          >
            <option value="all">Filmes e Séries</option>
            <option value="movie">Apenas Filmes</option>
            <option value="series">Apenas Séries</option>
          </select>

          <select
            aria-label="Época de lançamento"
            value={eraFilter}
            onChange={(e) => setEraFilter(e.target.value as 'all' | 'recent' | '2000s' | 'classic')}
            className="h-11 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs font-semibold text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
          >
            <option value="all">Qualquer época</option>
            <option value="recent">Recentes (2018+)</option>
            <option value="2000s">Anos 2000–2017</option>
            <option value="classic">Clássicos (&lt; 2000)</option>
          </select>

          <select
            aria-label="Origem do catálogo"
            value={sourceScope}
            onChange={(e) => setSourceScope(e.target.value as 'both' | 'local' | 'online')}
            className="h-11 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs font-semibold text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
          >
            <option value="both">Local + Online</option>
            <option value="local">Somente Acervo Local</option>
            <option value="online">Somente Addons Online</option>
          </select>

          <button
            type="button"
            aria-pressed={unwatchedOnly}
            onClick={() => setUnwatchedOnly((v) => !v)}
            className={`h-11 rounded-[var(--sc-radius-md)] border px-3.5 text-xs font-semibold transition cursor-pointer ${
              unwatchedOnly
                ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)]'
            }`}
          >
            Não assistidos
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sc-text-muted)]">
          <span className="sc-tabular">
            {loadingPool ? 'Buscando sugestões atualizadas...' : `${candidates.length} opções prontas para o sorteio`}
          </span>
          <button
            type="button"
            onClick={() => setSeed(Date.now())}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Renovar opções
          </button>
        </div>
      </div>

      {loadingPool && candidates.length === 0 ? (
        <SavanoLoader label="Preparando sugestões..." />
      ) : candidates.length === 0 ? (
        <div className="rounded-[var(--sc-radius-xl)] border border-dashed border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-10 text-center">
          <p className="m-0 text-sm text-[var(--sc-text-secondary)]">
            Nenhum título encontrado para essa combinação de temas. Tente marcar mais temas ou ampliar para Local + Online.
          </p>
        </div>
      ) : discoveryMode === 'roulette' ? (
        <div className="flex flex-col gap-5 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="m-0 text-lg font-bold text-[var(--sc-text-primary)]">Roleta de Cinema</h2>
              <p className="mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
                O tambor gira pelos títulos compatíveis e para exatamente no filme sorteado.
              </p>
            </div>
            <Button variant="primary" size="lg" onClick={spinRoulette} disabled={spinning}>
              <Shuffle className="h-4 w-4" />
              {spinning ? 'Girando...' : winnerCandidate ? 'Girar de novo' : 'Girar Roleta'}
            </Button>
          </div>

          <div
            ref={stageRef}
            className="relative overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-canvas)] py-5"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-0.5 -translate-x-1/2 bg-[var(--sc-accent)]"
            >
              <span className="absolute top-0 left-1/2 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-[var(--sc-accent)]" />
            </div>
            <div ref={trackRef} className="flex gap-3 will-change-transform">
              {reelPool.map((item, idx) => {
                const isWinner = winnerIndex === idx
                return (
                  <div
                    key={`${item.key}-${idx}`}
                    data-reel-idx={idx}
                    className={`w-32 shrink-0 rounded-[var(--sc-radius-md)] border p-2 transition-colors ${
                      isWinner
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]'
                    }`}
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-elevated)]">
                      {item.poster ? (
                        <img src={item.poster} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center p-2 text-center text-[11px] font-semibold text-[var(--sc-text-secondary)]">
                          {item.title}
                        </div>
                      )}
                    </div>
                    <p className="mt-2 mb-0 truncate text-xs font-semibold text-[var(--sc-text-primary)]">{item.title}</p>
                    <p className="sc-tabular m-0 truncate text-[10px] text-[var(--sc-text-muted)]">
                      {item.year || item.addonName}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {winnerCandidate && (
            <div className="flex flex-col gap-4 rounded-[var(--sc-radius-lg)] border border-[var(--sc-accent)]/40 bg-[var(--sc-bg-surface)] p-4 sm:flex-row sm:items-center">
              {winnerCandidate.poster && (
                <img
                  src={winnerCandidate.poster}
                  alt={winnerCandidate.title}
                  className="aspect-[2/3] w-24 shrink-0 rounded-[var(--sc-radius-sm)] object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  <Badge tone="accent">{winnerCandidate.kind === 'movie' ? 'Filme' : 'Série'}</Badge>
                  <Badge tone="neutral">{winnerCandidate.addonName}</Badge>
                  {winnerCandidate.year && <Badge tone="neutral" className="sc-tabular">{winnerCandidate.year}</Badge>}
                </div>
                <h3 className="m-0 text-lg font-bold text-[var(--sc-text-primary)]">{winnerCandidate.title}</h3>
                {winnerCandidate.overview && (
                  <p className="mt-1 mb-0 line-clamp-2 text-xs text-[var(--sc-text-secondary)]">{winnerCandidate.overview}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="primary" size="md" onClick={() => openCandidate(winnerCandidate, 'play')}>
                    <Play className="h-4 w-4 fill-current" />
                    Assistir agora
                  </Button>
                  <Button variant="secondary" size="md" onClick={() => openCandidate(winnerCandidate, 'details')}>
                    <Info className="h-4 w-4" />
                    Detalhes
                  </Button>
                  {winnerCandidate.localItem && onToggleWatchlist && (
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => onToggleWatchlist(winnerCandidate.localItem!)}
                    >
                      {winnerCandidate.localItem.inWatchlist ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {winnerCandidate.localItem.inWatchlist ? 'Na minha lista' : 'Minha lista'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {spinHistory.length > 0 && (
            <div className="border-t border-[var(--sc-border-subtle)] pt-3">
              <p className="mt-0 mb-2 text-xs font-semibold text-[var(--sc-text-muted)]">
                Sorteados nesta sessão <span className="sc-tabular">({spinHistory.length})</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {spinHistory.map((item) => (
                  <button
                    key={`hist-${item.key}`}
                    type="button"
                    onClick={() => setWinnerCandidate(item)}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-[var(--sc-radius-md)] border px-3 text-xs font-semibold transition cursor-pointer ${
                      winnerCandidate?.key === item.key
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                    }`}
                  >
                    <span className="max-w-44 truncate">{item.title}</span>
                    {item.year && <span className="sc-tabular text-[10px] opacity-75">{item.year}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : discoveryMode === 'swipe' ? (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col items-center rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-6">
            {activeSwipeCard ? (
              <>
                <div
                  onPointerDown={(e) => {
                    dragStartRef.current = e.clientX
                  }}
                  onPointerMove={(e) => {
                    if (dragStartRef.current === null) return
                    setDragOffsetX(Math.max(-140, Math.min(140, e.clientX - dragStartRef.current)))
                  }}
                  onPointerUp={() => {
                    if (dragOffsetX > 65) handleSwipeDecision(true)
                    else if (dragOffsetX < -65) handleSwipeDecision(false)
                    else setDragOffsetX(0)
                    dragStartRef.current = null
                  }}
                  style={{
                    transform: `translateX(${dragOffsetX}px) rotate(${dragOffsetX * 0.05}deg)`,
                  }}
                  className="w-full max-w-xs cursor-grab select-none overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] p-2 shadow-[var(--sc-shadow-card)] transition-transform duration-150 active:cursor-grabbing"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-canvas)]">
                    {activeSwipeCard.poster ? (
                      <img src={activeSwipeCard.poster} alt={activeSwipeCard.title} className="h-full w-full object-cover pointer-events-none" />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-center text-sm font-bold text-[var(--sc-text-secondary)]">
                        {activeSwipeCard.title}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <h3 className="m-0 truncate text-base font-bold text-[var(--sc-text-primary)]">{activeSwipeCard.title}</h3>
                    <p className="sc-tabular mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
                      {activeSwipeCard.addonName} {activeSwipeCard.year ? `· ${activeSwipeCard.year}` : ''}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3">
                  <Button variant="secondary" size="lg" onClick={() => handleSwipeDecision(false)}>
                    <ThumbsDown className="h-4 w-4" />
                    Pular
                  </Button>
                  <Button variant="primary" size="lg" onClick={() => handleSwipeDecision(true)}>
                    <ThumbsUp className="h-4 w-4" />
                    Curti
                  </Button>
                </div>
                <p className="sc-tabular mt-3 mb-0 text-xs text-[var(--sc-text-muted)]">
                  Carta {swipeIndex + 1} de {candidates.length} · Use as setas ← / →
                </p>
              </>
            ) : (
              <div className="py-10 text-center">
                <p className="m-0 text-sm text-[var(--sc-text-secondary)]">Você percorreu todas as cartas desta rodada.</p>
                <Button variant="primary" size="md" className="mt-4" onClick={startSwipeSession}>
                  Recomeçar pilha
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
                <Heart className="h-4 w-4 text-[var(--sc-accent)]" />
                Matches da Sessão
              </h2>
              <span className="sc-tabular text-xs font-semibold text-[var(--sc-text-muted)]">{likedPicks.length}</span>
            </div>
            {likedPicks.length === 0 ? (
              <p className="m-0 text-xs text-[var(--sc-text-muted)]">
                Curta os títulos à esquerda para montar sua shortlist da noite.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {likedPicks.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => openCandidate(item, 'play')}
                    className="flex items-center justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 py-2 text-left transition hover:border-[var(--sc-accent)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-semibold text-[var(--sc-text-primary)]">{item.title}</p>
                      <p className="sc-tabular m-0 text-[11px] text-[var(--sc-text-muted)]">{item.addonName}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sc-accent)]" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-5">
          {battleChampion ? (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <Trophy className="h-8 w-8 text-[var(--sc-accent)]" />
              <h2 className="m-0 text-2xl font-bold text-[var(--sc-text-primary)]">{battleChampion.title}</h2>
              <p className="m-0 max-w-md text-xs text-[var(--sc-text-secondary)]">
                Campeão do chaveamento entre os títulos selecionados para hoje.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" size="lg" onClick={() => openCandidate(battleChampion, 'play')}>
                  <Play className="h-4 w-4 fill-current" />
                  Assistir Campeão
                </Button>
                {battleChampion.localItem && onToggleWatchlist && (
                  <Button variant="secondary" size="lg" onClick={() => onToggleWatchlist(battleChampion.localItem!)}>
                    {battleChampion.localItem.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {battleChampion.localItem.inWatchlist ? 'Na minha lista' : 'Minha lista'}
                  </Button>
                )}
                <Button variant="secondary" size="lg" onClick={startBattle}>
                  Novo Torneio
                </Button>
              </div>
            </div>
          ) : battleLeft && battleRight ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
                  <Flame className="h-4 w-4 text-[var(--sc-accent)]" />
                  Duelo 1v1 — Escolha o vencedor
                </h2>
                <span className="sc-tabular text-xs text-[var(--sc-text-muted)]">
                  {battleRound.length} na chave atual
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[battleLeft, battleRight].map((fighter) => (
                  <button
                    key={fighter.key}
                    type="button"
                    onClick={() => pickBattleWinner(fighter)}
                    className="group flex flex-col overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3 text-left transition hover:border-[var(--sc-accent)] cursor-pointer"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-canvas)]">
                      {fighter.poster ? (
                        <img src={fighter.poster} alt={fighter.title} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                      ) : (
                        <div className="flex h-full items-center justify-center p-3 text-sm font-bold text-[var(--sc-text-secondary)]">
                          {fighter.title}
                        </div>
                      )}
                    </div>
                    <h3 className="mt-3 mb-0 truncate text-base font-bold text-[var(--sc-text-primary)]">{fighter.title}</h3>
                    <p className="sc-tabular mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
                      {fighter.addonName} {fighter.year ? `· ${fighter.year}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center">
              <p className="m-0 text-sm text-[var(--sc-text-secondary)]">São necessários pelo menos 2 títulos para iniciar a Batalha 1v1.</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
