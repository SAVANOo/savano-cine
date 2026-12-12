import {
  Check,
  Layers,
  Mail,
  RefreshCw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AddonMetaSummary } from '../../domain/addonTypes'
import type { LibraryItem, Profile } from '../../domain/catalog'
import { SPRING_TACTILE } from '../../domain/motionPresets'
import { isSoundEnabled, setSoundEnabled } from '../../domain/soundFx'
import type { OnlineMetaDiscoveryItem } from '../../hooks/useOnlineCatalogDiscovery'
import { SavanoLoader } from '../ui/SavanoLoader'
import { ArenaBracketStage } from './ArenaBracketStage'
import { MagneticDeckStage } from './MagneticDeckStage'
import { Reel3DStage } from './Reel3DStage'
import { SecretEnvelopeStage } from './SecretEnvelopeStage'
import { normalizeText, THEME_CHIPS, type SurpriseCandidate } from './surpriseTypes'

type SurprisePickerViewProps = {
  profileId?: string
  profiles?: Profile[]
  localCatalog: LibraryItem[]
  onlineTrending: OnlineMetaDiscoveryItem[]
  onPlayLocal: (item: LibraryItem) => void
  onOpenLocalDetails: (item: LibraryItem) => void
  onOpenOnlineItem: (item: AddonMetaSummary) => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

type DiscoveryMode = 'roulette' | 'swipe' | 'battle' | 'secret'

/**
 * Interactive "Me Surpreenda" discovery studio:
 * - Multi-theme backend discovery (`GET /api/discover/surprise`) with local fallback
 * - Mood-reactive stage atmosphere & tactile Web Audio feedback
 * - 4 distinct modes: 35mm 3D Reel, Magnetic Deck, Arena Bracket, and Secret Envelopes
 */
export function SurprisePickerView({
  profileId = '',
  profiles = [],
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
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryMode>('roulette')
  const [seed, setSeed] = useState(() => Date.now())
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled())
  const [arenaOverridePool, setArenaOverridePool] = useState<SurpriseCandidate[] | null>(null)
  const [arenaKey, setArenaKey] = useState(0)
  const [groupProfileId, setGroupProfileId] = useState('')
  const [minRating, setMinRating] = useState<0 | 6 | 7 | 8>(0)
  const [maxDurationMin, setMaxDurationMin] = useState<0 | 100 | 120 | 150>(0)

  const [apiItems, setApiItems] = useState<SurpriseCandidate[] | null>(null)
  const [loadingPool, setLoadingPool] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const stageContainerRef = useRef<HTMLElement | null>(null)
  const filtersPopoverRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!filtersOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (filtersPopoverRef.current && !filtersPopoverRef.current.contains(e.target as Node)) {
        setFiltersOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [filtersOpen])

  const activeFilterCount =
    (kindFilter !== 'all' ? 1 : 0) +
    (eraFilter !== 'all' ? 1 : 0) +
    (sourceScope !== 'both' ? 1 : 0) +
    (!unwatchedOnly ? 1 : 0) +
    (groupProfileId ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (maxDurationMin > 0 ? 1 : 0)

  const localMap = useMemo(() => {
    const map = new Map<string, LibraryItem>()
    for (const item of localCatalog) map.set(item.id, item)
    return map
  }, [localCatalog])

  const fetchPool = useCallback(
    async (nextSeed: number) => {
      setLoadingPool(true)
      const params = new URLSearchParams()
      if (profileId) params.set('profileId', profileId)
      if (groupProfileId) params.set('groupProfileId', groupProfileId)
      if (selectedThemes.length > 0) params.set('themes', selectedThemes.join(','))
      params.set('kind', kindFilter)
      params.set('scope', sourceScope)
      params.set('era', eraFilter)
      params.set('excludeWatched', unwatchedOnly ? '1' : '0')
      if (promptText.trim().length >= 2) params.set('q', promptText.trim())
      if (minRating > 0) params.set('minRating', String(minRating))
      if (maxDurationMin > 0) params.set('maxDuration', String(maxDurationMin))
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
    },
    [eraFilter, groupProfileId, kindFilter, localMap, maxDurationMin, minRating, profileId, promptText, selectedThemes, sourceScope, unwatchedOnly],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPool(seed)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [fetchPool, seed])

  const fallbackCandidates = useMemo<SurpriseCandidate[]>(() => {
    const targetGenres = new Set(
      THEME_CHIPS.filter((t) => selectedThemes.includes(t.id))
        .flatMap((t) => t.genres)
        .map((g) => g.toLowerCase()),
    )
    const qWords = normalizeText(promptText)
      .split(/\s+/)
      .filter((w) => w.length >= 2)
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

  function toggleTheme(id: string) {
    setSelectedThemes((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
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

  const moodGlowColor = selectedThemes.includes('horror')
    ? 'rgba(225, 29, 72, 0.14)'
    : selectedThemes.includes('scifi') || selectedThemes.includes('time-travel')
      ? 'rgba(56, 189, 248, 0.13)'
      : selectedThemes.includes('romance')
        ? 'rgba(244, 63, 94, 0.12)'
        : 'rgba(245, 158, 11, 0.13)'

  const arenaPool = useMemo(() => {
    if (arenaOverridePool && arenaOverridePool.length >= 2) return arenaOverridePool
    if (candidates.length === 0) return []
    const offset = seed % candidates.length
    return [...candidates.slice(offset), ...candidates.slice(0, offset)].slice(0, 8)
  }, [arenaOverridePool, candidates, seed])

  return (
    <section
      ref={stageContainerRef}
      onPointerMove={(e) => {
        const el = stageContainerRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
        el.style.setProperty('--my', `${e.clientY - rect.top}px`)
      }}
      className="relative flex flex-col gap-6 overflow-hidden rounded-[var(--sc-radius-xl)] p-1"
    >
      {/* Mood-Reactive Interactive Flashlight / Stage Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-500"
        style={{
          background: `radial-gradient(560px circle at var(--mx, 50%) var(--my, 20%), ${moodGlowColor}, transparent 72%)`,
        }}
      />

      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[var(--sc-text-primary)]">
            <Sparkles className="h-6 w-6 text-[var(--sc-accent-text)]" />
            Me Surpreenda
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--sc-text-secondary)]">
            Escolha o clima, ajuste os filtros e deixe a cabine sortear a sessão ideal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Alternar sons de cinema"
            title={soundOn ? 'Sons da cabine ativados' : 'Sons da cabine silenciados'}
            onClick={() => {
              const next = !soundOn
              setSoundOn(next)
              setSoundEnabled(next)
            }}
            className="flex h-10 w-10 items-center justify-center rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] transition hover:border-[var(--sc-accent)] hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            {soundOn ? <Volume2 className="h-4 w-4 text-[var(--sc-accent-text)]" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <div className="inline-flex flex-wrap rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-1 gap-1">
            {[
              { id: 'roulette' as const, label: 'Roleta', icon: RotateCw },
              { id: 'swipe' as const, label: 'Swipe', icon: Layers },
              { id: 'battle' as const, label: 'Batalha 1v1', icon: Swords },
              { id: 'secret' as const, label: 'Sessão Secreta', icon: Mail },
            ].map(({ id, label, icon: Icon }) => {
              const active = discoveryMode === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === 'battle') {
                      setArenaOverridePool(null)
                      setArenaKey((k) => k + 1)
                    }
                    setDiscoveryMode(id)
                  }}
                  className={`relative inline-flex min-h-10 items-center gap-2 rounded-[var(--sc-radius-sm)] px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-[var(--sc-accent-ink)]' : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="surprise-mode-pill"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-[var(--sc-radius-sm)] bg-[var(--sc-accent)]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Editorial Mood Rail & Search/Filter Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--sc-text-muted)]" />
            <input
              type="text"
              inputMode="search"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Busque por tema, clima ou título (ex.: Natal, viagem no tempo, assalto, zumbi)..."
              className="h-11 w-full rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 pr-9 pl-10 text-sm text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)] focus:border-[var(--sc-accent)] focus:outline-none"
            />
            {promptText && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setPromptText('')}
                className="absolute top-1/2 right-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--sc-text-muted)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div ref={filtersPopoverRef} className="relative">
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
              className={`inline-flex h-11 items-center gap-2 rounded-[var(--sc-radius-md)] border px-4 text-xs font-semibold transition cursor-pointer ${
                filtersOpen || activeFilterCount > 0
                  ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                  : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filtros</span>
              {activeFilterCount > 0 && (
                <span className="sc-tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sc-accent)] px-1.5 text-[10px] font-extrabold text-[var(--sc-accent-ink)]">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {filtersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={SPRING_TACTILE}
                  className="absolute top-13 right-0 z-40 w-80 max-w-[calc(100vw-2rem)] space-y-3.5 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-4 shadow-[var(--sc-shadow-modal)] backdrop-blur-xl"
                >
                  <div>
                    <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Formato</p>
                    <div className="grid grid-cols-3 gap-1 rounded-[var(--sc-radius-md)] bg-[var(--sc-bg-surface)] p-1">
                      {(
                        [
                          { id: 'all', label: 'Tudo' },
                          { id: 'movie', label: 'Filmes' },
                          { id: 'series', label: 'Séries' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setKindFilter(opt.id)}
                          className={`rounded-[var(--sc-radius-sm)] py-1.5 text-xs font-semibold transition cursor-pointer ${
                            kindFilter === opt.id
                              ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                              : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Época</p>
                    <div className="grid grid-cols-2 gap-1 rounded-[var(--sc-radius-md)] bg-[var(--sc-bg-surface)] p-1">
                      {(
                        [
                          { id: 'all', label: 'Qualquer' },
                          { id: 'recent', label: '2018+' },
                          { id: '2000s', label: '2000–17' },
                          { id: 'classic', label: 'Clássicos' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEraFilter(opt.id)}
                          className={`rounded-[var(--sc-radius-sm)] py-1.5 text-xs font-semibold transition cursor-pointer ${
                            eraFilter === opt.id
                              ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                              : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Origem</p>
                    <div className="grid grid-cols-3 gap-1 rounded-[var(--sc-radius-md)] bg-[var(--sc-bg-surface)] p-1">
                      {(
                        [
                          { id: 'both', label: 'Tudo' },
                          { id: 'local', label: 'Local' },
                          { id: 'online', label: 'Online' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSourceScope(opt.id)}
                          className={`rounded-[var(--sc-radius-sm)] py-1.5 text-xs font-semibold transition cursor-pointer ${
                            sourceScope === opt.id
                              ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                              : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Nota mínima</p>
                    <div className="grid grid-cols-4 gap-1 rounded-[var(--sc-radius-md)] bg-[var(--sc-bg-surface)] p-1">
                      {(
                        [
                          { id: 0, label: 'Qualquer' },
                          { id: 6, label: '6+' },
                          { id: 7, label: '7+' },
                          { id: 8, label: '8+' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={minRating === opt.id}
                          onClick={() => setMinRating(opt.id)}
                          className={`rounded-[var(--sc-radius-sm)] py-1.5 text-xs font-semibold transition cursor-pointer ${
                            minRating === opt.id
                              ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                              : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Duração máxima</p>
                    <div className="grid grid-cols-4 gap-1 rounded-[var(--sc-radius-md)] bg-[var(--sc-bg-surface)] p-1">
                      {(
                        [
                          { id: 0, label: 'Qualquer' },
                          { id: 100, label: '≤100m' },
                          { id: 120, label: '≤120m' },
                          { id: 150, label: '≤150m' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={maxDurationMin === opt.id}
                          onClick={() => setMaxDurationMin(opt.id)}
                          className={`rounded-[var(--sc-radius-sm)] py-1.5 text-xs font-semibold transition cursor-pointer ${
                            maxDurationMin === opt.id
                              ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                              : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={unwatchedOnly}
                    onClick={() => setUnwatchedOnly((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-[var(--sc-radius-md)] border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      unwatchedOnly
                        ? 'border-[var(--sc-accent)]/60 bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)]'
                    }`}
                  >
                    <span>Apenas não assistidos</span>
                    {unwatchedOnly && <Check className="h-3.5 w-3.5" />}
                  </button>

                  {profiles.filter((p) => p.id !== profileId).length > 0 && (
                    <div>
                      <p className="mt-0 mb-1.5 text-[11px] font-semibold text-[var(--sc-text-muted)]">Sessão em Grupo</p>
                      <button
                        type="button"
                        aria-pressed={Boolean(groupProfileId)}
                        onClick={() => {
                          if (groupProfileId) {
                            setGroupProfileId('')
                          } else {
                            const first = profiles.find((p) => p.id !== profileId)
                            setGroupProfileId(first?.id ?? '')
                          }
                        }}
                        className={`flex w-full items-center justify-between rounded-[var(--sc-radius-md)] border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          groupProfileId
                            ? 'border-[var(--sc-accent)]/60 bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                            : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)]'
                        }`}
                      >
                        <span>Combinar gostos com outro perfil</span>
                        {groupProfileId && <Check className="h-3.5 w-3.5" />}
                      </button>
                      {groupProfileId && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {profiles
                            .filter((p) => p.id !== profileId)
                            .map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                aria-pressed={groupProfileId === p.id}
                                onClick={() => setGroupProfileId(p.id)}
                                className={`rounded-[var(--sc-radius-sm)] border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                  groupProfileId === p.id
                                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                                    : 'border-[var(--sc-border-subtle)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                                }`}
                              >
                                {p.name}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-2.5 pl-1 text-xs text-[var(--sc-text-muted)]">
            <span className="sc-tabular">
              {loadingPool ? 'Buscando...' : `${candidates.length} títulos`}
            </span>
            <button
              type="button"
              onClick={() => setSeed(Date.now())}
              title="Renovar opções"
              className="inline-flex h-11 items-center gap-1.5 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/80 px-3.5 text-xs font-semibold text-[var(--sc-text-secondary)] transition hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Renovar opções</span>
            </button>
          </div>
        </div>

        {/* Architectural Mood Rail */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Climas e temas">
          {THEME_CHIPS.map((theme) => {
            const active = selectedThemes.includes(theme.id)
            return (
              <motion.button
                key={theme.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TACTILE}
                aria-pressed={active}
                onClick={() => toggleTheme(theme.id)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-[var(--sc-radius-sm)] border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--sc-accent)] border-l-2 bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/65 text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                <span>{theme.label}</span>
              </motion.button>
            )
          })}
          {selectedThemes.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedThemes([])}
              className="ml-1 inline-flex h-9 items-center px-2 text-xs font-semibold text-[var(--sc-text-muted)] hover:text-[var(--sc-accent-text)] cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Interactive Stage */}
      {loadingPool && candidates.length === 0 ? (
        <SavanoLoader label="Preparando sugestões..." />
      ) : candidates.length === 0 ? (
        <div className="rounded-[var(--sc-radius-xl)] border border-dashed border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-10 text-center">
          <p className="m-0 text-sm text-[var(--sc-text-secondary)]">
            Nenhum título encontrado para essa combinação de temas. Tente marcar mais temas ou ampliar para Local + Online.
          </p>
        </div>
      ) : discoveryMode === 'roulette' ? (
        <Reel3DStage
          candidates={candidates}
          onOpenCandidate={openCandidate}
          onToggleWatchlist={onToggleWatchlist}
        />
      ) : discoveryMode === 'swipe' ? (
        <MagneticDeckStage
          candidates={candidates}
          onOpenCandidate={openCandidate}
          onSendToArena={(picks) => {
            setArenaOverridePool(picks)
            setArenaKey((k) => k + 1)
            setDiscoveryMode('battle')
          }}
        />
      ) : discoveryMode === 'battle' ? (
        <ArenaBracketStage
          key={`${arenaKey}-${arenaPool.map((c) => c.key).join('|')}`}
          initialPool={arenaPool}
          onOpenCandidate={openCandidate}
          onToggleWatchlist={onToggleWatchlist}
          onRestart={() => {
            setArenaOverridePool(null)
            setArenaKey((k) => k + 1)
            setSeed(Date.now())
          }}
        />
      ) : (
        <SecretEnvelopeStage
          candidates={candidates}
          onOpenCandidate={openCandidate}
          onToggleWatchlist={onToggleWatchlist}
        />
      )}
    </section>
  )
}
