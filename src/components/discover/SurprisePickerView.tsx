import {
  Check,
  Layers,
  Mail,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AddonMetaSummary } from '../../domain/addonTypes'
import type { LibraryItem } from '../../domain/catalog'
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

  const [apiItems, setApiItems] = useState<SurpriseCandidate[] | null>(null)
  const [loadingPool, setLoadingPool] = useState(false)
  const stageContainerRef = useRef<HTMLElement | null>(null)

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
    },
    [eraFilter, kindFilter, localMap, profileId, promptText, selectedThemes, sourceScope, unwatchedOnly],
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
            <Sparkles className="h-6 w-6 text-[var(--sc-accent)]" />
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
            {soundOn ? <Volume2 className="h-4 w-4 text-[var(--sc-accent)]" /> : <VolumeX className="h-4 w-4" />}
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

      {/* Multi-Theme Cartridges & Calibration Bar */}
      <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[var(--sc-text-primary)]">
            Temas de interesse{' '}
            <span className="sc-tabular text-xs font-normal text-[var(--sc-text-muted)]">
              ({selectedThemes.length} selecionado(s))
            </span>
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
              <motion.button
                key={theme.id}
                type="button"
                whileTap={{ scale: 0.95 }}
                transition={SPRING_TACTILE}
                aria-pressed={active}
                onClick={() => toggleTheme(theme.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-[var(--sc-radius-md)] border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {theme.label}
              </motion.button>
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
