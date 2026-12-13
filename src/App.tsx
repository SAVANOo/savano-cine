import { Search, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AddonMetaSummary } from './domain/addonTypes'
import { AddonCarouselRow } from './components/home/AddonCarouselRow'
import { HeroCarousel } from './components/home/HeroCarousel'
import { MediaCarousel } from './components/home/MediaCarousel'
import { UnifiedCarouselRow, type UnifiedCarouselItem } from './components/home/UnifiedCarouselRow'
import { CommandPalette } from './components/layout/CommandPalette'
import { AppFooter } from './components/layout/AppFooter'
import { NotFoundView } from './components/layout/NotFoundView'
import { Sidebar } from './components/layout/Sidebar'
import { MediaCard } from './components/media/MediaCard'
import type {
  ArtworkCandidateGroup,
  CatalogHistory,
  CatalogRefreshStatus,
} from './components/modals/CatalogModals'
import { PinGate } from './components/profile/PinGate'
import { ProfileGate } from './components/profile/ProfileGate'
import { ProfileModal } from './components/profile/ProfileModal'
import { ProfileSettingsModal } from './components/profile/ProfileSettingsModal'
import { UnlockGuideModal } from './components/onboarding/UnlockGuideModal'
import { CatalogSkeleton } from './components/ui/CatalogSkeleton'
import { OnboardingTour } from './components/ui/OnboardingTour'
import { SavanoLoader } from './components/ui/SavanoLoader'
import { SearchableSelect } from './components/ui/SearchableSelect'

const AddonDetailView = lazy(() =>
  import('./components/addons/AddonDetailView').then((m) => ({ default: m.AddonDetailView })),
)

const OnlineCatalogView = lazy(() =>
  import('./components/addons/OnlineCatalogView').then((m) => ({ default: m.OnlineCatalogView })),
)
const SurprisePickerView = lazy(() =>
  import('./components/discover/SurprisePickerView').then((m) => ({ default: m.SurprisePickerView })),
)
const SocialFeedView = lazy(() =>
  import('./components/social/SocialFeedView').then((m) => ({ default: m.SocialFeedView })),
)
const CalendarView = lazy(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView })),
)
const RemoteControlView = lazy(() =>
  import('./components/player/RemoteControlView').then((m) => ({ default: m.RemoteControlView })),
)
const AdminView = lazy(() =>
  import('./components/admin/AdminView').then((m) => ({ default: m.AdminView })),
)
const ShowDetailView = lazy(() =>
  import('./components/media/ShowDetailView').then((m) => ({ default: m.ShowDetailView })),
)
const VideoPlayer = lazy(() =>
  import('./components/player/VideoPlayer').then((m) => ({ default: m.VideoPlayer })),
)
import {
  library as mockLibrary,
  mediaSources as mockSources,
  profiles as mockProfiles,
} from './data/mockCatalog'
import type { LibraryItem, MediaKind, MediaSource, Profile, ReviewItem } from './domain/catalog'
import { proxiedArtwork } from './domain/artworkProxy'
import { useGamepadNavigation } from './hooks/useGamepadNavigation'
import { useOnlineCatalogDiscovery } from './hooks/useOnlineCatalogDiscovery'
import {
  resolvePlayableMedia,
  translateGenre,
  type PlayableMedia,
} from './domain/uiHelpers'
import { installGlobalTelemetry, setTelemetryProfile, trackNavigation } from './domain/telemetry'
import { fetchWithTimeout } from './domain/http'

function readCachedCatalog(profileId: string): LibraryItem[] | null {
  try {
    const raw = sessionStorage.getItem(`sc_catalog_${profileId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null
  } catch {
    return null
  }
}

const TODAY_KEY = new Date().toISOString().slice(0, 10)
const CURRENT_YEAR = new Date().getFullYear()

function getInitialDeepLinkId(): string | null {
  const match = window.location.pathname.match(/^\/(?:series|movies)\/([^/]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const VIEW_TO_KIND = {
  local: 'Local',
  online: 'Online',
  filmes: 'Filme',
  series: 'Série',
  continuar: 'Continuar',
  descobrir: 'Descobrir',
  social: 'Social',
  calendario: 'Calendário',
} as const

const KIND_TO_VIEW: Record<string, string> = {
  Local: 'local',
  Online: 'online',
  Filme: 'filmes',
  Série: 'series',
  Continuar: 'continuar',
  Descobrir: 'descobrir',
  Social: 'social',
  Calendário: 'calendario',
}

function getInitialKindFromUrl(): 'Todos' | 'Local' | 'Online' | 'Filme' | 'Série' | 'Continuar' | 'Descobrir' | 'Social' | 'Calendário' {
  if (typeof window === 'undefined') return 'Todos'
  const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()
  const viewParam = new URLSearchParams(window.location.search).get('view')?.toLowerCase() || ''
  const key = pathSlug === 'comunidade' ? 'social' : pathSlug || viewParam
  return VIEW_TO_KIND[key as keyof typeof VIEW_TO_KIND] ?? 'Todos'
}

function isKnownPath(pathname: string): boolean {
  const clean = pathname.replace(/^\/+|\/+$/g, '').toLowerCase()
  if (!clean) return true
  if (/^(series|movies)\/[^/]+$/.test(clean)) return true
  if (/^online\/[^/]+\/.+$/.test(clean)) return true
  if (clean === 'comunidade') return true
  return clean in VIEW_TO_KIND
}

function getInitialAddonItemFromUrl(): AddonMetaSummary | null {
  if (typeof window === 'undefined') return null
  const sp = new URLSearchParams(window.location.search)
  const pathMatch = window.location.pathname.match(/^\/online\/([^/]+)\/(.+)$/)
  if (pathMatch) {
    const type = decodeURIComponent(pathMatch[1])
    const idOrTitle = decodeURIComponent(pathMatch[2])
    return {
      id: idOrTitle,
      type,
      name: sp.get('title') || idOrTitle,
      poster: sp.get('poster') || null,
      description: '',
      releaseInfo: null,
      addonId: sp.get('addon') || sp.get('addonId') || undefined,
    }
  }
  const raw = sp.get('online')
  if (!raw) return null
  const colonIdx = raw.indexOf(':')
  if (colonIdx <= 0) return null
  const type = raw.slice(0, colonIdx)
  const id = raw.slice(colonIdx + 1)
  if (!id) return null
  return {
    id,
    type,
    name: sp.get('title') || id,
    poster: sp.get('poster') || null,
    description: '',
    releaseInfo: null,
    addonId: sp.get('addonId') || undefined,
  }
}

export function App() {
  const [remoteSessionCode, setRemoteSessionCode] = useState<string>(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('remote')?.trim() || ''
  })
  const [notFound, setNotFound] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    if (new URLSearchParams(window.location.search).has('remote')) return false
    return !isKnownPath(window.location.pathname)
  })
  const [activeKind, setActiveKind] = useState<'Todos' | 'Local' | 'Online' | 'Filme' | 'Série' | 'Continuar' | 'Descobrir' | 'Social' | 'Calendário'>(() => getInitialKindFromUrl())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [unlockGuideOpen, setUnlockGuideOpen] = useState(false)
  const [installedAddonCount, setInstalledAddonCount] = useState(0)
  const [hasStreamSource, setHasStreamSource] = useState(false)
  const [guideDismissVersion, setGuideDismissVersion] = useState(0)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  const [activeGenre, setActiveGenre] = useState('Todos')
  const [quickContext, setQuickContext] = useState<'none' | 'today' | 'short' | 'recent' | 'classic'>('none')
  const [localSubTab, setLocalSubTab] = useState<'all' | 'Filme' | 'Série'>('all')
  const [sortOrder, setSortOrder] = useState<'default' | 'az' | 'year-desc'>('default')
  const [unwatchedOnly, setUnwatchedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [searchHighlightIndex, setSearchHighlightIndex] = useState(-1)
  const [searchHistoryRefresh, setSearchHistoryRefresh] = useState(0)
  const [catalogNotice, setCatalogNotice] = useState('')
  const [onlineContinueItems, setOnlineContinueItems] = useState<
    Array<{
      mediaKey?: string
      contentKey?: string
      title: string
      type?: string
      poster: string | null
      season?: number | null
      episode?: number | null
      positionSec: number
      durationSec: number
      updatedAt: string
    }>
  >([])
  const [apiRecommendations, setApiRecommendations] = useState<
    Array<{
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
      isLocalAvailable: boolean
      reason: string
    }> | null
  >(null)
  const [activeAddonItem, setActiveAddonItem] = useState<AddonMetaSummary | null>(() => getInitialAddonItemFromUrl())
  const [tourOpen, setTourOpen] = useState(false)
  const [kindAddonSections, setKindAddonSections] = useState<
    Array<{ key: string; title: string; items: AddonMetaSummary[] }>
  >([])
  const [kindAddonLoading, setKindAddonLoading] = useState(false)
  const [selectedShowId, setSelectedShowId] = useState<string | null>(() => getInitialDeepLinkId())
  const [adminOpen, setAdminOpen] = useState(() => {
    if (typeof window === 'undefined') return false
    const tab = new URLSearchParams(window.location.search).get('tab')
    return Boolean(
      tab && ['review', 'artwork', 'history', 'logs', 'telemetry', 'addons', 'server'].includes(tab),
    )
  })
  const [adminTab, setAdminTab] = useState<'review' | 'artwork' | 'history' | 'logs' | 'telemetry' | 'addons' | 'server'>(() => {
    if (typeof window === 'undefined') return 'review'
    const tab = new URLSearchParams(window.location.search).get('tab')
    if (tab && ['review', 'artwork', 'history', 'logs', 'telemetry', 'addons', 'server'].includes(tab)) {
      return tab as 'review' | 'artwork' | 'history' | 'logs' | 'telemetry' | 'addons' | 'server'
    }
    return 'review'
  })

  const getProfileSessionCookie = () => {
    if (typeof document === 'undefined') return ''
    const match = document.cookie.match(/(?:^|;\s*)sc_profile_session=([^;]+)/)
    if (!match) return ''
    const raw = decodeURIComponent(match[1])
    const cut = raw.lastIndexOf('.')
    return cut > 0 ? raw.slice(0, cut) : raw
  }

  const setProfileSessionCookie = async (profileId: string, password?: string) => {
    if (typeof window === 'undefined') return
    await fetchWithTimeout('/api/session/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileId, password: password || undefined }),
    }).catch(() => undefined)
  }

  const initialCookieProfile = getProfileSessionCookie()
  const initialTvProfile = (() => {
    if (typeof window === 'undefined') return ''
    try {
      if (localStorage.getItem('savano-cine-tv-mode') === '1') {
        return localStorage.getItem('savano-cine-last-profile') || ''
      }
    } catch {
      // ignore
    }
    return ''
  })()
  const [theme, setTheme] = useState<'dark' | 'light' | 'momolada'>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('sc_theme') : null
    return saved === 'light' || saved === 'momolada' ? saved : 'dark'
  })
  const [pinLocked, setPinLocked] = useState(false)
  const [profileGateOpen, setProfileGateOpen] = useState(() => !initialCookieProfile && !initialTvProfile)
  const [pendingUnlockProfile, setPendingUnlockProfile] = useState<Profile | null>(null)
  const [unlockPassword, setUnlockPassword] = useState('')
  const [unlockError, setUnlockError] = useState('')
  const [unlockedProfiles, setUnlockedProfiles] = useState<Set<string>>(() => new Set())
  const [activeProfileId, setActiveProfileId] = useState(() => initialCookieProfile || initialTvProfile)

  useEffect(() => {
    const density = (() => {
      try {
        const val = localStorage.getItem(`savano-cine-density:${activeProfileId}`)
        return val === 'compact' || val === 'comfortable' ? val : 'padrao'
      } catch {
        return 'padrao'
      }
    })()
    document.documentElement.setAttribute('data-density', density)
  }, [activeProfileId, settingsOpen])
  const { addonSearchResults, addonSearching, homeTrendingOnline } = useOnlineCatalogDiscovery(
    query,
    !pinLocked && !profileGateOpen && Boolean(activeProfileId),
  )
  const [catalog, setCatalog] = useState<LibraryItem[]>(() =>
    initialCookieProfile ? readCachedCatalog(initialCookieProfile) ?? mockLibrary : [],
  )
  const [catalogLoading, setCatalogLoading] = useState(() =>
    Boolean(initialCookieProfile && !readCachedCatalog(initialCookieProfile)),
  )
  const [sources, setSources] = useState<MediaSource[]>(mockSources)
  const [sourcesError, setSourcesError] = useState('')
  const [profiles, setProfiles] = useState<Profile[]>(() => {
    try {
      const raw = sessionStorage.getItem('sc_profiles_cache')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as Profile[]
      }
    } catch {
      // ignore
    }
    return mockProfiles
  })
  const [profileFading, setProfileFading] = useState(false)

  const [selectedMedia, setSelectedMedia] = useState<PlayableMedia | null>(null)
  const [playerCapabilities, setPlayerCapabilities] = useState<{
    ffmpeg: boolean
    transcoding?: boolean
    ffprobe: boolean
    vlc: boolean
    deviceLibrary?: boolean
    safLibrary?: boolean
    nativePlayer?: boolean
    mode?: string
  } | null>(null)
  const [deviceScanning, setDeviceScanning] = useState(false)

  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([])
  const [reviewError, setReviewError] = useState('')
  const [artworkCandidates, setArtworkCandidates] = useState<ArtworkCandidateGroup[]>([])
  const [artworkCandidatesError, setArtworkCandidatesError] = useState('')
  const [catalogHistory, setCatalogHistory] = useState<CatalogHistory>({
    archived: [],
    titleChanges: [],
  })
  const [catalogRefresh, setCatalogRefresh] = useState<CatalogRefreshStatus>({
    state: 'idle',
    sourceIds: [],
    results: [],
  })
  const [profileEditorOpen, setProfileEditorOpen] = useState(false)
  const [editingProfile, setEditingProfile] = useState<Profile | undefined>(undefined)
  const lastRefreshState = useRef(catalogRefresh.state)

  const selectedShow = useMemo(
    () => (selectedShowId ? catalog.find((item) => item.id === selectedShowId || item.mediaId === selectedShowId) ?? null : null),
    [catalog, selectedShowId],
  )

  const setSelectedShow = useCallback((item: LibraryItem | null) => {
    setSelectedShowId(item?.id ?? null)
    if (item?.kind === 'Série' && item.hasNewEpisode && activeProfileId) {
      const totalEps = (item.seasons ?? []).reduce((sum, s) => sum + s.episodes.length, 0)
      if (totalEps > 0) {
        void fetchWithTimeout('/api/watchlist/seen-episodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: activeProfileId, targetId: item.id, episodeCount: totalEps }),
        }).catch(() => undefined)
      }
    }
  }, [activeProfileId])

  const completeProfileSwitch = useCallback(
    async (nextId: string) => {
      await setProfileSessionCookie(nextId)
      try {
        localStorage.setItem('savano-cine-last-profile', nextId)
      } catch {
        // ignore
      }
      setProfileGateOpen(false)
      if (nextId === activeProfileId) return
      setProfileFading(true)
      const cached = readCachedCatalog(nextId)
      if (cached) {
        setCatalog(cached)
        setCatalogLoading(false)
      } else {
        setCatalogLoading(true)
      }
      setActiveKind('Todos')
      setSelectedShowId(null)
      setActiveAddonItem(null)
      setQuery('')
      setCatalogNotice('')
      setAdminOpen(false)
      if (window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/')
      }
      setActiveProfileId(nextId)
      window.setTimeout(() => setProfileFading(false), 550)
    },
    [activeProfileId],
  )

  const handleProfileChange = useCallback(
    (nextId: string) => {
      const target = profiles.find((p) => p.id === nextId)
      if (target?.hasPassword && !unlockedProfiles.has(nextId)) {
        setPendingUnlockProfile(target)
        setUnlockPassword('')
        setUnlockError('')
        return
      }
      void completeProfileSwitch(nextId)
    },
    [completeProfileSwitch, profiles, unlockedProfiles],
  )

  useEffect(() => {
    let active = true
    fetchWithTimeout('/api/session', {}, 8000)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean } | null) => {
        if (!active || !data || data.authenticated !== false) return
        setActiveProfileId('')
        setProfileGateOpen(true)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    installGlobalTelemetry()
    fetchWithTimeout('/api/auth/pin')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { required?: boolean; authenticated?: boolean } | null) => {
        if (data?.required && !data.authenticated) {
          setPinLocked(true)
        }
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setTelemetryProfile(activeProfileId || null)
  }, [activeProfileId])

  useEffect(() => {
    const viewName = selectedMedia
      ? 'player'
      : adminOpen
        ? `admin:${adminTab}`
        : activeAddonItem
          ? `addon_detail:${activeAddonItem.type || 'item'}`
          : selectedShowId
            ? 'show_detail'
            : `catalog:${activeKind || 'all'}`
    trackNavigation(viewName, {
      mediaTitle: selectedMedia?.title,
      showId: selectedShowId,
      addonId: activeAddonItem?.id,
    })
  }, [selectedMedia, adminOpen, adminTab, activeAddonItem, selectedShowId, activeKind])

  useEffect(() => {
    if (pinLocked || profileGateOpen || !activeProfileId) return
    if (typeof navigator !== 'undefined' && navigator.webdriver) return
    const current = profiles.find((p) => p.id === activeProfileId)
    if (!current || current.tourCompleted !== false) return
    const key = `savano-cine-tour-done:${activeProfileId}`
    if (!localStorage.getItem(key)) {
      const timer = window.setTimeout(() => setTourOpen(true), 650)
      return () => window.clearTimeout(timer)
    }
  }, [activeProfileId, pinLocked, profileGateOpen, profiles])

  useEffect(() => {
    fetchWithTimeout('/api/player/capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then(setPlayerCapabilities)
      .catch(() => undefined)
  }, [])



  useEffect(() => {
    if (activeKind !== 'Filme' && activeKind !== 'Série') {
      return
    }
    const targetType = activeKind === 'Filme' ? 'movie' : 'series'
    let cancelled = false
    Promise.resolve()
      .then(() => {
        if (!cancelled) setKindAddonLoading(true)
        return fetchWithTimeout('/api/addons')
      })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (addonsPayload: { addons?: Array<{ id: string; name: string; enabled: boolean; catalogs?: Array<{ id: string; type: string; name?: string }> }> } | null) => {
        if (cancelled) return
        const addons = (addonsPayload?.addons || []).filter((a) => a.enabled)
        const picks: Array<{ addonId: string; addonName: string; catalogId: string; title: string }> = []
        for (const addon of addons) {
          for (const cat of addon.catalogs || []) {
            if (cat.type === targetType && !picks.some((p) => p.addonId === addon.id && p.catalogId === cat.id)) {
              picks.push({
                addonId: addon.id,
                addonName: addon.name,
                catalogId: cat.id,
                title: cat.name ? `${cat.name} · ${addon.name}` : addon.name,
              })
            }
          }
        }
        const selected = picks.slice(0, 4)
        const results = await Promise.all(
          selected.map(async (pick) => {
            try {
              const params = new URLSearchParams({ type: targetType, id: pick.catalogId })
              const r = await fetchWithTimeout(`/api/addons/${encodeURIComponent(pick.addonId)}/catalog?${params.toString()}`)
              if (!r.ok) return null
              const data = (await r.json()) as { metas?: AddonMetaSummary[] }
              const items = (data.metas || []).filter((m) => Boolean(m.poster)).slice(0, 18)
              if (items.length === 0) return null
              return { key: `${pick.addonId}:${pick.catalogId}`, title: pick.title, items }
            } catch {
              return null
            }
          }),
        )
        if (!cancelled) {
          setKindAddonSections(results.filter((x): x is { key: string; title: string; items: AddonMetaSummary[] } => Boolean(x)))
        }
      })
      .catch(() => {
        if (!cancelled) setKindAddonSections([])
      })
      .finally(() => {
        if (!cancelled) setKindAddonLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeKind])

  const refreshReview = useCallback(() => {
    fetchWithTimeout('/api/review')
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null)
          throw new Error(body?.error || 'Não foi possível carregar os itens de revisão.')
        }
        return res.json()
      })
      .then((items) => {
        setReviewItems(items)
        setReviewError('')
      })
      .catch((err: Error) => setReviewError(err.message))
  }, [])

  const refreshHistory = useCallback(() => {
    fetchWithTimeout('/api/catalog/history')
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then(setCatalogHistory)
      .catch(() => setCatalogHistory({ archived: [], titleChanges: [] }))
  }, [])

  const refreshArtworkCandidates = useCallback(() => {
    fetchWithTimeout('/api/artwork/candidates')
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null)
          throw new Error(body?.error || 'Não foi possível carregar os candidatos de arte.')
        }
        return res.json()
      })
      .then((groups) => {
        setArtworkCandidates(groups)
        setArtworkCandidatesError('')
      })
      .catch((err: Error) => setArtworkCandidatesError(err.message))
  }, [])

  const refreshProfiles = useCallback(() => {
    fetchWithTimeout('/api/profiles')
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((items: Profile[]) => {
        if (items.length > 0) {
          setProfiles(items)
          try {
            sessionStorage.setItem('sc_profiles_cache', JSON.stringify(items))
          } catch {
            // ignore
          }
        }
      })
      .catch(() => undefined)
  }, [])

  const refreshCatalogAndSources = useCallback(() => {
    fetchWithTimeout(`/api/library?profileId=${encodeURIComponent(activeProfileId)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((items: LibraryItem[]) => {
        setCatalog(items)
        try {
          sessionStorage.setItem(`sc_catalog_${activeProfileId}`, JSON.stringify(items))
        } catch {
          // ignore quota exceeded
        }
      })
      .catch(() => undefined)
      .finally(() => setCatalogLoading(false))

    fetchWithTimeout('/api/sources')
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((items) => {
        setSources(items)
        setSourcesError('')
      })
      .catch(() => setSourcesError('API indisponível no momento.'))

    fetchWithTimeout(`/api/addons/progress?profileId=${encodeURIComponent(activeProfileId)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((items) => setOnlineContinueItems(Array.isArray(items) ? items : []))
      .catch(() => setOnlineContinueItems([]))

    refreshReview()
    refreshArtworkCandidates()
    refreshHistory()
  }, [activeProfileId, refreshArtworkCandidates, refreshHistory, refreshReview])
  const scanDeviceLibrary = useCallback(async () => {
    setDeviceScanning(true)
    setCatalogNotice('')
    try {
      const res = await fetchWithTimeout('/api/library/scan', { method: 'POST' })
      const payload = (await res.json().catch(() => null)) as { count?: number; permission?: boolean } | null
      if (!res.ok) {
        setCatalogNotice('Não foi possível escanear o aparelho agora.')
        return
      }
      if (payload?.permission === false) {
        setCatalogNotice('Permita o acesso a vídeos nas configurações do Android para ver a galeria local.')
        return
      }
      setCatalogNotice(
        payload?.count && payload.count > 0
          ? `${payload.count} vídeo(s) do aparelho encontrado(s).`
          : 'Nenhum vídeo encontrado na galeria deste aparelho.',
      )
      refreshCatalogAndSources()
    } catch {
      setCatalogNotice('Erro de rede ao escanear o aparelho.')
    } finally {
      setDeviceScanning(false)
    }
  }, [refreshCatalogAndSources])

  const deviceLibraryAvailable = Boolean(playerCapabilities?.deviceLibrary)
  const safLibraryAvailable = Boolean(playerCapabilities?.safLibrary)
  const isLocalPlatform = playerCapabilities?.mode === 'android-local'
  const [safFolder, setSafFolder] = useState<string>('')

  const forgetSafFolder = useCallback(async () => {
    try {
      await fetchWithTimeout('/api/saf/forget', { method: 'POST' }, 8000)
      setSafFolder('')
      setCatalogNotice('Pasta do celular removida do acervo.')
      refreshCatalogAndSources()
    } catch {
      setCatalogNotice('Não foi possível remover a pasta agora.')
    }
  }, [refreshCatalogAndSources])

  const openAndroidSettings = useCallback(() => {
    const bridge = (window as unknown as { SavanoNative?: { openAppSettings?: () => void } }).SavanoNative
    bridge?.openAppSettings?.()
  }, [])

  const pickSafFolder = useCallback(() => {
    const bridge = (window as unknown as { SavanoNative?: { pickFolder?: () => void } }).SavanoNative
    if (!bridge?.pickFolder) {
      setCatalogNotice('Escolher pasta está disponível apenas no app Android.')
      return
    }
    bridge.pickFolder()
  }, [])

  useEffect(() => {
    if (!safLibraryAvailable) return
    let active = true
    const loadStatus = () => {
      fetchWithTimeout('/api/saf/status')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { hasFolder?: boolean; folder?: string | null } | null) => {
          if (active && data?.hasFolder) setSafFolder(data.folder || 'Pasta do aparelho')
        })
        .catch(() => undefined)
    }
    loadStatus()
    const onSafUpdated = () => {
      loadStatus()
      void scanDeviceLibrary()
    }
    window.addEventListener('savano:saf-updated', onSafUpdated)
    return () => {
      active = false
      window.removeEventListener('savano:saf-updated', onSafUpdated)
    }
  }, [safLibraryAvailable, scanDeviceLibrary])

  useEffect(() => {
    refreshProfiles()
    if (!pinLocked && !profileGateOpen && activeProfileId) {
      refreshCatalogAndSources()
    }
  }, [activeProfileId, pinLocked, profileGateOpen, refreshCatalogAndSources, refreshProfiles])

  useEffect(() => {
    let active = true
    const poll = () => {
      fetchWithTimeout('/api/catalog/refresh')
        .then((res) => (res.ok ? res.json() : null))
        .then((status: CatalogRefreshStatus | null) => {
          if (active && status) setCatalogRefresh(status)
        })
        .catch(() => undefined)
    }
    poll()
    if (catalogRefresh.state !== 'running') return () => { active = false }
    const timer = window.setInterval(poll, 2000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [catalogRefresh.state])

  useEffect(() => {
    if (lastRefreshState.current === 'running' && catalogRefresh.state !== 'running') {
      refreshCatalogAndSources()
    }
    lastRefreshState.current = catalogRefresh.state
  }, [catalogRefresh.state, refreshCatalogAndSources])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (selectedMedia) setSelectedMedia(null)
        else if (profileEditorOpen) setProfileEditorOpen(false)
        else if (adminOpen) setAdminOpen(false)
        else if (selectedShow) setSelectedShow(null)
      }
      if (
        event.key === '/' &&
        event.target instanceof HTMLElement &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
      ) {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('#sc-search-input')?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [adminOpen, profileEditorOpen, selectedMedia, selectedShow, setSelectedShow])

  useEffect(() => {
    if (selectedMedia) document.title = `${selectedMedia.title} · Savano Cine`
    else if (selectedShow) document.title = `${selectedShow.title} · Savano Cine`
    else if (activeAddonItem) {
      const cleanName = activeAddonItem.name
        .replace(/\s*[—-]\s*T\d+:E\d+.*$/i, '')
        .replace(/\s*\([^)]*\)\s*$/, '')
        .trim()
      document.title = `${cleanName || activeAddonItem.name} · Savano Cine`
    } else if (adminOpen) document.title = `${adminTab === 'addons' ? 'Addons' : 'Admin'} · Savano Cine`
    else if (activeKind !== 'Todos') document.title = `${activeKind} · Savano Cine`
    else document.title = 'Savano Cine'
  }, [activeAddonItem, activeKind, adminOpen, adminTab, selectedMedia, selectedShow])

  const skipNextHistoryPushRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined' || remoteSessionCode) return
    let targetPath = '/'
    const sp = new URLSearchParams()
    if (selectedShow) {
      targetPath = `/series/${encodeURIComponent(selectedShow.id)}`
    } else if (activeAddonItem) {
      const cleanName = activeAddonItem.name
        .replace(/\s*[—-]\s*T\d+:E\d+.*$/i, '')
        .replace(/\s*\([^)]*\)\s*$/, '')
        .trim()
      const slug =
        activeAddonItem.id === 'search' ||
        activeAddonItem.id.startsWith('/api/') ||
        activeAddonItem.id.startsWith('http')
          ? cleanName || activeAddonItem.name
          : activeAddonItem.id
      targetPath = `/online/${encodeURIComponent(activeAddonItem.type)}/${encodeURIComponent(slug)}`
      if (activeAddonItem.addonId) sp.set('addon', activeAddonItem.addonId)
    } else if (adminOpen) {
      sp.set('tab', adminTab)
    } else if (activeKind !== 'Todos' && KIND_TO_VIEW[activeKind]) {
      const viewSlug = KIND_TO_VIEW[activeKind] === 'social' ? 'comunidade' : KIND_TO_VIEW[activeKind]
      targetPath = `/${viewSlug}`
    }
    const qs = sp.toString()
    const targetUrl = qs ? `${targetPath}?${qs}` : targetPath
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (skipNextHistoryPushRef.current) {
      skipNextHistoryPushRef.current = false
      return
    }
    if (currentUrl !== targetUrl) {
      window.history.pushState({ scNav: true }, '', targetUrl)
    }
  }, [activeAddonItem, activeKind, adminOpen, adminTab, remoteSessionCode, selectedShow])

  useEffect(() => {
    const onPopState = () => {
      if (selectedMedia) {
        setSelectedMedia(null)
        return
      }
      if (profileEditorOpen) {
        setProfileEditorOpen(false)
        return
      }
      skipNextHistoryPushRef.current = true
      const nextShowId = getInitialDeepLinkId()
      setSelectedShowId(nextShowId)
      const nextAddon = getInitialAddonItemFromUrl()
      setActiveAddonItem(nextAddon)
      const tab = new URLSearchParams(window.location.search).get('tab')
      if (tab && ['review', 'artwork', 'history', 'logs', 'addons', 'server'].includes(tab)) {
        setAdminOpen(true)
        setAdminTab(tab as 'review' | 'artwork' | 'history' | 'logs' | 'addons' | 'server')
      } else {
        setAdminOpen(false)
      }
      setActiveKind(getInitialKindFromUrl())
      setNotFound(!isKnownPath(window.location.pathname))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [profileEditorOpen, selectedMedia, setSelectedShowId])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (selectedMedia || profileGateOpen || profileEditorOpen || pendingUnlockProfile) return
      if (adminOpen) {
        setAdminOpen(false)
      } else if (activeAddonItem) {
        setActiveAddonItem(null)
      } else if (selectedShow) {
        setSelectedShow(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeAddonItem, adminOpen, pendingUnlockProfile, profileEditorOpen, profileGateOpen, selectedMedia, selectedShow, setSelectedShow])

  const activeProfile =
    (activeProfileId ? profiles.find((p) => p.id === activeProfileId) : undefined) ??
    profiles[0] ??
    mockProfiles[0]
  const isActiveAdmin =
    Boolean(activeProfileId) && Boolean(activeProfile.isAdmin)
  const isFamilyProfile =
    Boolean(activeProfileId) && activeProfile.id === 'profile-family'
  const effectiveTheme = theme === 'momolada' && !isFamilyProfile ? 'dark' : theme
  useEffect(() => {
    if (pinLocked || profileGateOpen || !activeProfileId) return
    let active = true
    fetchWithTimeout('/api/addons')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!active || !Array.isArray(data)) return
        setInstalledAddonCount(data.length)
        setHasStreamSource(
          data.some((addon: { enabled?: boolean; resources?: unknown }) => {
            if (addon?.enabled === false) return false
            const resources = Array.isArray(addon?.resources) ? addon.resources : []
            return resources.some((entry) => {
              if (typeof entry === 'string') return entry === 'stream'
              if (entry && typeof entry === 'object' && 'name' in entry) {
                return (entry as { name?: unknown }).name === 'stream'
              }
              return false
            })
          }),
        )
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [activeProfileId, pinLocked, profileGateOpen, unlockGuideOpen, adminOpen])

  const guideDismissed = useMemo(() => {
    void guideDismissVersion
    if (!activeProfileId) return true
    try {
      return localStorage.getItem(`savano-cine-guide-dismissed:${activeProfileId}`) === '1'
    } catch {
      return true
    }
  }, [activeProfileId, guideDismissVersion])

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme
    try {
      localStorage.setItem('sc_theme', effectiveTheme)
    } catch {
      // ignore storage quota errors
    }
  }, [effectiveTheme])

  useEffect(() => {
    if (typeof window === 'undefined' || isActiveAdmin) return
    const params = new URLSearchParams(window.location.search)
    if (params.has('tab')) {
      window.history.replaceState(null, '', window.location.pathname || '/')
    }
  }, [isActiveAdmin])

  const connectedGamepad = useGamepadNavigation(Boolean(selectedMedia))

  const playLibraryItem = useCallback((item: LibraryItem) => {
    if (item.sourceStatus === 'offline') {
      setCatalogNotice(
        `A fonte "${item.sourceName || 'HD externo'}" está desconectada no momento. Conecte o dispositivo e clique em Atualizar na barra lateral.`,
      )
      setSelectedShow(item)
      return
    }
    setCatalogNotice('')
    const playable = resolvePlayableMedia(item)
    if (!playable) {
      setSelectedShow(item)
      return
    }
    if (item.kind === 'Filme' && !playable.nextEpisode) {
      const itemGenres = new Set((item.genres ?? []).map((g) => g.toLowerCase()))
      const candidates = catalog.filter(
        (c) => c.id !== item.id && c.kind === 'Filme' && c.sourceStatus !== 'offline' && Boolean(c.mediaUrl),
      )
      const bestNext =
        candidates.find((c) => (c.genres ?? []).some((g) => itemGenres.has(g.toLowerCase())) && (c.progress ?? 0) < 90) ??
        candidates.find((c) => (c.progress ?? 0) < 90) ??
        candidates[0]
      if (bestNext) {
        const nextPlayable = resolvePlayableMedia(bestNext, true)
        if (nextPlayable) playable.nextEpisode = nextPlayable
      }
    }
    setSelectedMedia(playable)
  }, [catalog, setSelectedShow])

  const toggleWatchlist = useCallback(
    async (item: LibraryItem) => {
      const targetType = item.kind === 'Série' ? 'show' : 'movie'
      const nextVal = !item.inWatchlist
      setCatalog((prev) => {
        const updated = prev.map((entry) =>
          entry.id === item.id ? { ...entry, inWatchlist: nextVal } : entry,
        )
        try {
          sessionStorage.setItem(`sc_catalog_${activeProfileId}`, JSON.stringify(updated))
        } catch {
          // ignore
        }
        return updated
      })
      try {
        await fetchWithTimeout('/api/watchlist/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: activeProfileId, targetType, targetId: item.id }),
        })
      } catch {
        // ignore offline fallback
      }
    },
    [activeProfileId],
  )

  const triggerArtworkSearch = useCallback(
    async (item: LibraryItem) => {
      const targetType = item.kind === 'Série' ? 'show' : 'movie'
      const targetId = item.kind === 'Série' ? item.id : item.mediaId || item.id
      try {
        await fetchWithTimeout('/api/artwork/candidates/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetType, targetId }),
        })
        refreshArtworkCandidates()
        refreshCatalogAndSources()
      } finally {
        setAdminTab('artwork')
        setAdminOpen(true)
        setSelectedShow(null)
      }
    },
    [refreshArtworkCandidates, refreshCatalogAndSources, setSelectedShow],
  )

  const visibleCatalog = useMemo(() => {
    if (!activeProfile.isKids) return catalog
    const blockedRe = /terror|horror|crime|adult|\+18|south park|energia do homem|deadpool/i
    return catalog.filter(
      (item) =>
        !blockedRe.test(item.title) &&
        !(item.genres ?? []).some((g) => /terror|horror|crime|adult/i.test(g)),
    )
  }, [activeProfile.isKids, catalog])

  const genreOptions = useMemo(() => {
    const set = new Set<string>()
    for (const item of visibleCatalog) {
      for (const genre of item.genres ?? []) set.add(genre)
    }
    return Array.from(set).sort((a, b) => translateGenre(a).localeCompare(translateGenre(b), 'pt-BR'))
  }, [visibleCatalog])

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const list = visibleCatalog.filter((item) => {
      if (activeKind === 'Continuar') {
        if (!item.resume && (item.progress ?? 0) <= 0) return false
      } else if (activeKind === 'Local') {
        if (localSubTab !== 'all' && item.kind !== localSubTab) return false
      } else if (activeKind !== 'Todos' && item.kind !== activeKind) {
        return false
      }
      if (activeGenre !== 'Todos' && !(item.genres ?? []).includes(activeGenre)) return false
      if (unwatchedOnly && (item.progress ?? 0) >= 90) return false
      if (quickContext === 'today' && ((item.progress ?? 0) > 0 || Boolean(item.resume))) return false
      if (quickContext === 'short' && (!item.durationSeconds || item.durationSeconds > 100 * 60)) return false
      if (quickContext === 'recent' && (item.year ?? 0) < CURRENT_YEAR - 2) return false
      if (quickContext === 'classic' && (item.year ?? 0) >= 1990) return false
      if (!normalized) return true
      return (
        item.title.toLowerCase().includes(normalized) ||
        item.detail.toLowerCase().includes(normalized) ||
        (item.overview ?? '').toLowerCase().includes(normalized) ||
        (item.genres ?? []).some((g) => translateGenre(g).toLowerCase().includes(normalized))
      )
    })
    if (sortOrder === 'az') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
    }
    if (sortOrder === 'year-desc') {
      return [...list].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, 'pt-BR'))
    }
    if (activeKind === 'Continuar') {
      return [...list].sort((a, b) => {
        const ta = a.resume?.updatedAt ? Date.parse(a.resume.updatedAt) : 0
        const tb = b.resume?.updatedAt ? Date.parse(b.resume.updatedAt) : 0
        return tb - ta
      })
    }
    return list
  }, [activeGenre, activeKind, localSubTab, query, quickContext, sortOrder, unwatchedOnly, visibleCatalog])

  const isFilteredView =
    activeKind !== 'Todos' || activeGenre !== 'Todos' || quickContext !== 'none' || sortOrder !== 'default' || unwatchedOnly || query.trim().length > 0

  const dailySeed = useMemo(() => {
    const raw = `${activeProfileId}:${TODAY_KEY}`
    let hash = 2166136261
    for (let i = 0; i < raw.length; i += 1) {
      hash ^= raw.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
  }, [activeProfileId])

  const recommendedItems = useMemo(() => {
    const preferredGenres = new Map<string, number>()
    for (const item of catalog) {
      const weight =
        (item.inWatchlist ? 3 : 0) +
        ((item.progress ?? 0) > 0 ? 2 : 0) +
        ((item.rating?.score ?? 0) >= 4 ? 3 : 0)
      if (weight <= 0) continue
      for (const genre of item.genres ?? []) {
        const key = genre.toLowerCase()
        preferredGenres.set(key, (preferredGenres.get(key) ?? 0) + weight)
      }
    }

    const hashId = (id: string) => {
      let h = dailySeed
      for (let i = 0; i < id.length; i += 1) {
        h ^= id.charCodeAt(i)
        h = Math.imul(h, 16777619)
      }
      return (h >>> 0) % 1000
    }

    return [...catalog]
      .filter((item) => (item.progress ?? 0) === 0 && !item.resume)
      .map((item) => {
        const genreScore = (item.genres ?? []).reduce(
          (acc, g) => acc + (preferredGenres.get(g.toLowerCase()) ?? 0),
          0,
        )
        const artBonus = item.artwork.posterUrl || item.artwork.bannerUrl ? 2 : 0
        const jitter = hashId(item.id) / 1000
        return { item, score: genreScore + artBonus + jitter }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 18)
      .map((entry) => entry.item)
  }, [catalog, dailySeed])

  useEffect(() => {
    if (pinLocked || profileGateOpen || !activeProfileId) return
    let cancelled = false
    fetchWithTimeout(`/api/recommendations?profileId=${encodeURIComponent(activeProfileId)}&seed=${dailySeed}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: typeof apiRecommendations } | null) => {
        if (!cancelled && Array.isArray(data?.items) && data.items.length > 0) {
          setApiRecommendations(data.items)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [activeProfileId, dailySeed, pinLocked, profileGateOpen])

  const heroItems = useMemo(() => {
    const withBanner = catalog.filter((item) => Boolean(item.artwork.bannerUrl))
    const withArt = withBanner.length > 0 ? withBanner : catalog.filter((item) => Boolean(item.artwork.posterUrl))
    const pool = withArt.length > 0 ? withArt : catalog
    if (pool.length <= 6) return pool
    const scoreHero = (id: string) => {
      let h = dailySeed ^ 0x9e3779b9
      for (let i = 0; i < id.length; i += 1) {
        h ^= id.charCodeAt(i)
        h = Math.imul(h, 16777619)
      }
      return h >>> 0
    }
    return [...pool]
      .sort((a, b) => scoreHero(a.id) - scoreHero(b.id))
      .slice(0, 6)
  }, [catalog, dailySeed])

  // MC-23: when the local library is empty (fresh device / no folder yet), the hero falls back to
  // the addons' trending catalog so the home screen never opens blank in local mode.
  const onlineHeroItems = useMemo<LibraryItem[]>(() => {
    if (homeTrendingOnline.length === 0) return []
    return homeTrendingOnline.slice(0, 6).map((item) => {
      const kind: MediaKind = /series|anime|tv/i.test(item.type) ? 'Série' : 'Filme'
      const poster = proxiedArtwork(item.poster) ?? undefined
      return {
        id: `addon:${item.addonName}:${item.id}`,
        title: item.name,
        kind,
        meta: [item.releaseInfo, item.addonName].filter(Boolean).join(' · ') || 'Catálogo dos addons',
        detail: item.description || '',
        overview: item.description || undefined,
        posterClass: 'from-amber-900/40 via-neutral-900 to-black',
        artwork: { posterUrl: poster, source: poster ? 'tmdb' : 'none', verified: Boolean(poster) },
        tags: hasStreamSource ? ['online'] : ['online', 'sem-fonte'],
        sourceName: item.addonName,
        sourceStatus: hasStreamSource ? 'online' : 'offline',
      } satisfies LibraryItem
    })
  }, [homeTrendingOnline, hasStreamSource])

  const heroSlides = useMemo<LibraryItem[]>(() => {
    if (catalog.length > 0) return heroItems
    return onlineHeroItems
  }, [catalog.length, heroItems, onlineHeroItems])

  // Online hero slides are metadata-only, so opening them reuses the addon detail flow.
  const onlineHeroLookup = useMemo(() => {
    const map = new Map<string, AddonMetaSummary>()
    for (const item of homeTrendingOnline) {
      map.set(`addon:${item.addonName}:${item.id}`, {
        id: item.id,
        type: item.type,
        name: item.name,
        poster: item.poster,
        description: item.description || '',
        releaseInfo: item.releaseInfo,
        addonName: item.addonName,
      })
    }
    return map
  }, [homeTrendingOnline])

  const continueWatching = useMemo(
    () =>
      catalog
        .filter((item) => Boolean(item.resume) || ((item.progress ?? 0) > 0 && (item.progress ?? 0) < 90))
        .sort((a, b) => {
          const ta = a.resume?.updatedAt ? Date.parse(a.resume.updatedAt) : 0
          const tb = b.resume?.updatedAt ? Date.parse(b.resume.updatedAt) : 0
          return tb - ta
        }),
    [catalog],
  )

  const unifiedContinueItems = useMemo<UnifiedCarouselItem[]>(() => {
    const localEntries = continueWatching.map((item) => {
      const updatedMs = item.resume?.updatedAt ? Date.parse(item.resume.updatedAt) : 0
      const pct = Math.max(1, Math.min(99, Math.round(item.progress ?? 0)))
      return {
        updatedMs,
        entry: {
          key: `cont-local:${item.id}`,
          source: 'local' as const,
          title: item.title,
          subtitle: item.resume?.season && item.resume?.episode ? `T${item.resume.season}:E${item.resume.episode} · ${pct}% · Acervo Local` : `${pct}% · Acervo Local`,
          kindLabel: item.kind,
          poster: item.artwork.bannerUrl || item.artwork.posterUrl || null,
          progressPct: pct,
          isLocalAvailable: true,
          localItem: item,
        } satisfies UnifiedCarouselItem,
      }
    })

    const onlineEntries = onlineContinueItems.map((entry) => {
      const updatedMs = entry.updatedAt ? Date.parse(entry.updatedAt) : 0
      const pct = entry.durationSec > 0 ? Math.min(100, Math.round((entry.positionSec / entry.durationSec) * 100)) : 0
      const rawKey = String(entry.mediaKey || entry.contentKey || entry.title)
      const cleanId = /^tt\d+:\d+:\d+$/.test(rawKey) ? rawKey.split(':')[0] : rawKey.replace(/^addon:/, '')
      const isPlayableUrl = cleanId.startsWith('/api/') || /^https?:\/\//i.test(cleanId)
      return {
        updatedMs,
        entry: {
          key: `cont-online:${rawKey}`,
          source: 'online' as const,
          title: entry.title,
          subtitle: `${entry.season && entry.episode ? `T${entry.season}:E${entry.episode} · ` : ''}${pct}% · Online`,
          kindLabel: entry.type === 'series' ? 'Série' : 'Filme',
          poster: entry.poster || null,
          progressPct: pct,
          isLocalAvailable: false,
          playableUrl: isPlayableUrl ? cleanId : undefined,
          startPosition: entry.positionSec,
          onlineItem: isPlayableUrl
            ? undefined
            : {
                id: cleanId,
                type: entry.type || 'movie',
                name: entry.title,
                poster: entry.poster,
                description: '',
                releaseInfo: `${entry.season && entry.episode ? `T${entry.season}:E${entry.episode} · ` : ''}${pct}%`,
              },
        } satisfies UnifiedCarouselItem,
      }
    })

    return [...localEntries, ...onlineEntries]
      .sort((a, b) => b.updatedMs - a.updatedMs)
      .map((x) => x.entry)
  }, [continueWatching, onlineContinueItems])

  const localByIdMap = useMemo(() => new Map(catalog.map((it) => [it.id, it])), [catalog])

  const unifiedRecommendedItems = useMemo<UnifiedCarouselItem[]>(() => {
    if (apiRecommendations && apiRecommendations.length > 0) {
      return apiRecommendations.map((rec) => ({
        key: rec.key,
        source: rec.source,
        title: rec.title,
        subtitle: `${rec.reason}${rec.year ? ` · ${rec.year}` : ''}`,
        kindLabel: rec.kind === 'series' ? 'Série' : 'Filme',
        poster: rec.poster,
        isLocalAvailable: rec.isLocalAvailable,
        localItem: rec.source === 'local' ? localByIdMap.get(rec.id) : undefined,
        onlineItem:
          rec.source === 'online'
            ? {
                id: rec.id,
                type: rec.kind,
                name: rec.title,
                poster: rec.poster,
                description: rec.overview || '',
                releaseInfo: rec.year ? String(rec.year) : null,
                addonName: rec.addonName,
              }
            : undefined,
      }))
    }
    return recommendedItems.map((item) => ({
      key: `rec-local:${item.id}`,
      source: 'local' as const,
      title: item.title,
      subtitle: `${item.year ? `${item.year} · ` : ''}Acervo Local`,
      kindLabel: item.kind,
      poster: item.artwork.posterUrl || item.artwork.bannerUrl || null,
      isLocalAvailable: true,
      localItem: item,
    }))
  }, [apiRecommendations, localByIdMap, recommendedItems])

  const handleUnifiedSelect = useCallback(
    (entry: UnifiedCarouselItem) => {
      if (entry.source === 'local' && entry.localItem) {
        playLibraryItem(entry.localItem)
        return
      }
      if (entry.playableUrl) {
        setSelectedMedia({
          mediaId: '',
          title: entry.title,
          url: entry.playableUrl,
          poster: entry.poster || undefined,
          startPosition: entry.startPosition ?? 0,
        })
        return
      }
      if (entry.onlineItem) {
        setActiveAddonItem(entry.onlineItem)
      }
    },
    [playLibraryItem],
  )

  const handleRemoveUnifiedContinue = useCallback(
    (entry: UnifiedCarouselItem) => {
      if (entry.source === 'local' && entry.localItem) {
        const target = entry.localItem
        void fetchWithTimeout(
          `/api/progress?profileId=${encodeURIComponent(activeProfileId)}&mediaId=${encodeURIComponent(target.mediaId || target.id)}`,
          { method: 'DELETE' },
        )
          .then(() => refreshCatalogAndSources())
          .catch(() => undefined)
        return
      }
      const rawKey = entry.key.replace(/^cont-online:/, '')
      setOnlineContinueItems((prev) =>
        prev.filter((item) => String(item.mediaKey || item.contentKey || item.title) !== rawKey),
      )
      void fetchWithTimeout(
        `/api/addons/progress?profileId=${encodeURIComponent(activeProfileId)}&mediaKey=${encodeURIComponent(rawKey)}`,
        { method: 'DELETE' },
      ).catch(() => undefined)
    },
    [activeProfileId, refreshCatalogAndSources],
  )

  const searchHistoryKey = `savano-cine-search-history:${activeProfileId || 'default'}`
  const searchHistoryList = useMemo(() => {
    void searchHistoryRefresh
    try {
      const raw = JSON.parse(localStorage.getItem(searchHistoryKey) || '[]')
      return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : []
    } catch {
      return [] as string[]
    }
  }, [searchHistoryKey, searchHistoryRefresh])

  const saveSearchTerm = (term: string) => {
    const clean = term.trim()
    if (clean.length < 2) return
    try {
      const next = [clean, ...searchHistoryList.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8)
      localStorage.setItem(searchHistoryKey, JSON.stringify(next))
      setSearchHistoryRefresh((n) => n + 1)
    } catch {
      // ignore storage errors
    }
  }

  const removeSearchTerm = (term: string) => {
    try {
      const next = searchHistoryList.filter((item) => item !== term)
      localStorage.setItem(searchHistoryKey, JSON.stringify(next))
      setSearchHistoryRefresh((n) => n + 1)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const clean = query.trim()
    if (clean.length < 3) return
    const timer = window.setTimeout(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(searchHistoryKey) || '[]')
        const existing = Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []
        const next = [clean, ...existing.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8)
        localStorage.setItem(searchHistoryKey, JSON.stringify(next))
        setSearchHistoryRefresh((n) => n + 1)
      } catch {
        // ignore
      }
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [query, searchHistoryKey])

  const visibleSearchHistory = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return searchHistoryList
    return searchHistoryList.filter((item) => item.toLowerCase().includes(q) && item.toLowerCase() !== q)
  }, [query, searchHistoryList])

  const watchlistItems = useMemo(
    () => catalog.filter((item) => Boolean(item.inWatchlist)),
    [catalog],
  )

  const shuffleForRow = useCallback(
    (items: LibraryItem[], rowKey: string) => {
      const score = (id: string) => {
        let h = dailySeed
        const raw = `${rowKey}:${id}`
        for (let i = 0; i < raw.length; i += 1) {
          h ^= raw.charCodeAt(i)
          h = Math.imul(h, 16777619)
        }
        return h >>> 0
      }
      return [...items].sort((a, b) => score(a.id) - score(b.id))
    },
    [dailySeed],
  )

  const moviesRow = useMemo(
    () => shuffleForRow(catalog.filter((item) => item.kind === 'Filme'), 'movies').slice(0, 20),
    [catalog, shuffleForRow],
  )

  const seriesRow = useMemo(
    () => shuffleForRow(catalog.filter((item) => item.kind === 'Série'), 'series').slice(0, 20),
    [catalog, shuffleForRow],
  )

  const genreCarousels = useMemo(() => {
    const genreAffinity = new Map<string, number>()
    for (const item of catalog) {
      const weight =
        (item.inWatchlist ? 3 : 0) +
        ((item.progress ?? 0) > 0 ? 2 : 0) +
        ((item.rating?.score ?? 0) >= 4 ? 3 : 0)
      if (weight <= 0) continue
      for (const g of item.genres ?? []) {
        genreAffinity.set(g, (genreAffinity.get(g) ?? 0) + weight)
      }
    }
    const dailyGenreJitter = (genre: string) => {
      let h = dailySeed
      for (let i = 0; i < genre.length; i += 1) {
        h ^= genre.charCodeAt(i)
        h = Math.imul(h, 16777619)
      }
      return ((h >>> 0) % 100) / 100
    }
    return genreOptions
      .map((genre) => ({
        genre,
        label: translateGenre(genre),
        score: (genreAffinity.get(genre) ?? 0) + dailyGenreJitter(genre),
        items: shuffleForRow(
          catalog.filter((item) => (item.genres ?? []).includes(genre)),
          `genre:${genre}`,
        ).slice(0, 18),
      }))
      .filter((row) => row.items.length >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
  }, [catalog, dailySeed, genreOptions, shuffleForRow])

  const goHome = useCallback(() => {
    setSelectedShow(null)
    setAdminOpen(false)
    setActiveGenre('Todos')
    setQuickContext('none')
    setUnwatchedOnly(false)
    setQuery('')
    setCatalogNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/')
    }
  }, [setSelectedShow])

  if (remoteSessionCode) {
    return (
      <Suspense fallback={<SavanoLoader fullscreen label="Conectando controle remoto..." />}>
        <RemoteControlView
          sessionCode={remoteSessionCode}
          onExit={() => {
            setRemoteSessionCode('')
            window.history.replaceState(null, '', '/')
          }}
        />
      </Suspense>
    )
  }

  if (notFound) {
    return (
      <NotFoundView
        onGoHome={() => {
          setNotFound(false)
          window.history.replaceState(null, '', '/')
          goHome()
        }}
      />
    )
  }

  return (
    <div
      className={`flex min-h-screen flex-col bg-[var(--sc-bg-canvas)] text-[var(--sc-text-primary)] transition-opacity duration-200 ${
        profileFading ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <div aria-hidden="true" className="sc-film-grain" />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-[var(--sc-accent)] focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Pular para o conteúdo
      </a>

      {!pinLocked && !profileGateOpen && Boolean(activeProfileId) && (
        <>
          <Sidebar
        sources={sources}
        sourcesError={sourcesError}
        activeProfile={activeProfile}
        profiles={profiles}
        activeKind={activeKind}
        onSelectKind={(nextKind) => {
          setActiveAddonItem(null)
          setActiveKind(nextKind)
          goHome()
        }}
        onSelectProfile={handleProfileChange}
        onOpenProfileEditor={(profile) => {
          setEditingProfile(profile)
          setProfileEditorOpen(true)
        }}
        onOpenPreferences={() => setSettingsOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onGoHome={() => {
          setActiveAddonItem(null)
          setActiveKind('Todos')
          goHome()
        }}
        onOpenAdmin={() => {
          if (!isActiveAdmin) return
          setActiveAddonItem(null)
          setSelectedShow(null)
          setAdminTab(playerCapabilities?.mode === 'android-local' ? 'addons' : 'review')
          setAdminOpen(true)
        }}
        onOpenAddons={() => {
          if (!isActiveAdmin) return
          setActiveAddonItem(null)
          setSelectedShow(null)
          setAdminTab('addons')
          setAdminOpen(true)
        }}
        onStartTour={() => setTourOpen(true)}
        onOpenUnlockGuide={() => setUnlockGuideOpen(true)}
        adminActive={adminOpen && isActiveAdmin}
        addonsActive={adminOpen && isActiveAdmin && adminTab === 'addons'}
        onRefreshCatalog={() => void fetchWithTimeout('/api/catalog/refresh', { method: 'POST' })}
        onSourceAdded={refreshCatalogAndSources}
        refreshing={catalogRefresh.state === 'running'}
        refreshStatus={
          catalogRefresh.state === 'running'
            ? 'Escaneando fontes...'
            : catalogRefresh.state === 'succeeded'
              ? 'Catálogo atualizado.'
              : catalogRefresh.error || ''
        }
        adminBadgeCount={reviewItems.length + artworkCandidates.length}
        gamepadConnected={Boolean(connectedGamepad)}
        theme={effectiveTheme}
        onChangeTheme={setTheme}
        localMode={playerCapabilities?.mode === 'android-local'}
      />

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1640px] min-w-0 flex-1 px-4 py-5 outline-none sm:px-6 sm:py-6">
        {!guideDismissed && !adminOpen && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] px-4 py-3">
            <p className="m-0 text-xs text-[var(--sc-text-primary)]">
              <strong>Primeira vez por aqui?</strong> Siga o roteiro de 5 passos para instalar addons,
              ativar legendas e liberar os recursos opcionais.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUnlockGuideOpen(true)}
                className="rounded-[var(--sc-radius-sm)] bg-[var(--sc-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sc-accent-ink)] cursor-pointer"
              >
                Abrir roteiro
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    if (activeProfileId) {
                      localStorage.setItem(`savano-cine-guide-dismissed:${activeProfileId}`, '1')
                    }
                  } catch {
                    // ignore storage errors
                  }
                  setGuideDismissVersion((v) => v + 1)
                }}
                className="rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--sc-text-secondary)] cursor-pointer"
              >
                Não mostrar
              </button>
            </div>
          </div>
        )}
        {/* Top Search & Genre Filter Bar */}
        {!(adminOpen && isActiveAdmin) && activeKind !== 'Online' && activeKind !== 'Descobrir' && activeKind !== 'Social' && (
          <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div data-tour="search-bar" className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--sc-text-muted)]" />
              <input
                id="sc-search-input"
                type="text"
                autoComplete="off"
                name="savano-search-query"
                value={query}
                onFocus={() => {
                  setSearchFocused(true)
                  setSearchHighlightIndex(-1)
                }}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && visibleSearchHistory.length > 0) {
                    e.preventDefault()
                    setSearchFocused(true)
                    setSearchHighlightIndex((i) => (i + 1) % visibleSearchHistory.length)
                    return
                  }
                  if (e.key === 'ArrowUp' && visibleSearchHistory.length > 0) {
                    e.preventDefault()
                    setSearchFocused(true)
                    setSearchHighlightIndex((i) => (i <= 0 ? visibleSearchHistory.length - 1 : i - 1))
                    return
                  }
                  if (e.key === 'Escape') {
                    setSearchFocused(false)
                    setSearchHighlightIndex(-1)
                    return
                  }
                  if (e.key === 'Enter') {
                    if (searchFocused && searchHighlightIndex >= 0 && visibleSearchHistory[searchHighlightIndex]) {
                      e.preventDefault()
                      setQuery(visibleSearchHistory[searchHighlightIndex])
                      setSelectedShow(null)
                      setSearchFocused(false)
                      setSearchHighlightIndex(-1)
                      return
                    }
                    if (query.trim().length >= 2) {
                      saveSearchTerm(query)
                      setSearchFocused(false)
                    }
                  }
                }}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setSearchHighlightIndex(-1)
                  setSelectedShow(null)
                }}
                placeholder="Buscar filmes, séries ou gêneros (/)"
                className="h-10 w-full rounded-full border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] pr-9 pl-10 text-sm text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)] focus:border-[var(--sc-accent)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--sc-text-muted)] hover:text-[var(--sc-text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {searchFocused && visibleSearchHistory.length > 0 && (
                <div className="absolute top-12 right-0 left-0 z-40 overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] py-1.5 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold text-[var(--sc-text-muted)]">
                    <span>Buscas recentes · {activeProfile.name}</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        localStorage.removeItem(searchHistoryKey)
                        setSearchHistoryRefresh((n) => n + 1)
                      }}
                      className="text-[var(--sc-accent-text)] hover:underline cursor-pointer"
                    >
                      Limpar
                    </button>
                  </div>
                  {visibleSearchHistory.map((term, idx) => (
                    <div
                      key={term}
                      className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-[var(--sc-text-primary)] hover:bg-[var(--sc-bg-surface)] ${
                        idx === searchHighlightIndex ? 'bg-[var(--sc-bg-surface)]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setQuery(term)
                          setSelectedShow(null)
                          setSearchFocused(false)
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5 shrink-0 text-[var(--sc-text-muted)]" />
                        <span className="truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover ${term} do histórico`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => removeSearchTerm(term)}
                        className="rounded p-1 text-[var(--sc-text-muted)] hover:bg-white/10 hover:text-[var(--sc-text-primary)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <SearchableSelect
                label="Filtrar por gênero"
                value={activeGenre}
                onChange={(next) => {
                  setActiveGenre(next)
                  setSelectedShow(null)
                }}
                className="w-44"
                placeholder="Todos os gêneros"
                searchPlaceholder="Buscar gênero..."
                options={[
                  { value: 'Todos', label: 'Todos os gêneros' },
                  ...genreOptions.map((genre) => ({ value: genre, label: translateGenre(genre) })),
                ]}
              />

              <select
                aria-label="Ordenar catálogo"
                value={sortOrder}
                onChange={(event) => {
                  setSortOrder(event.target.value as 'default' | 'az' | 'year-desc')
                  setSelectedShow(null)
                }}
                className="h-10 rounded-full border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-4 text-xs font-semibold text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
              >
                <option value="default">Ordem padrão</option>
                <option value="az">Título (A–Z)</option>
                <option value="year-desc">Mais recentes</option>
              </select>

              <button
                type="button"
                aria-pressed={unwatchedOnly}
                onClick={() => {
                  setUnwatchedOnly((value) => !value)
                  setSelectedShow(null)
                }}
                className={`h-10 rounded-full border px-3.5 text-xs font-semibold transition cursor-pointer ${
                  unwatchedOnly
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                Não assistidos
              </button>

              <span className="hidden text-xs text-[var(--sc-text-muted)] sm:inline">
                {filteredItems.length} título(s)
              </span>
            </div>
          </header>
        )}

        {catalogNotice && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-[var(--sc-radius-md)] border border-amber-500/50 bg-amber-500/15 px-4 py-3 text-xs font-medium text-[var(--sc-text-primary)]"
          >
            <span>{catalogNotice}</span>
            <button
              type="button"
              onClick={() => setCatalogNotice('')}
              className="rounded border-0 bg-black/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--sc-text-primary)] hover:bg-black/25 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {adminOpen && isActiveAdmin ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <AdminView
              key={adminTab}
              initialTab={adminTab}
              reviewItems={reviewItems}
              reviewError={reviewError}
              artworkGroups={artworkCandidates}
              artworkError={artworkCandidatesError}
              history={catalogHistory}
              onBack={() => {
                setAdminOpen(false)
                if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('tab')) {
                  window.history.replaceState(null, '', window.location.pathname || '/')
                }
              }}
              onRefreshAll={refreshCatalogAndSources}
              onPlayMedia={(media) => setSelectedMedia(media)}
              localMode={playerCapabilities?.mode === 'android-local'}
            />
          </Suspense>
        ) : activeAddonItem ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <AddonDetailView
              key={`${activeAddonItem.type}:${activeAddonItem.id}`}
              item={activeAddonItem}
              localCatalog={catalog}
              profileId={activeProfile.id}
              profiles={profiles}
              isAdmin={isActiveAdmin}
              onBack={() => setActiveAddonItem(null)}
              onPlayStream={(media) => setSelectedMedia(media)}
              onPlayLocal={(localItem) => playLibraryItem(localItem)}
            />
          </Suspense>
        ) : activeKind === 'Social' ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <SocialFeedView
              activeProfile={activeProfile}
              profiles={profiles}
              localCatalog={catalog}
              onOpenLocalItem={(item) => {
                setSelectedShow(item)
                setActiveKind('Todos')
              }}
              onSearchTitle={(title) => {
                setQuery(title)
                setActiveKind('Todos')
              }}
              onToggleWatchlist={(item) => void toggleWatchlist(item)}
            />
          </Suspense>
        ) : activeKind === 'Calendário' ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <CalendarView
              profileId={activeProfile.id}
              catalog={catalog}
              onOpenShow={(item) => {
                setSelectedShow(item)
                setActiveKind('Todos')
              }}
              onPlayShow={playLibraryItem}
            />
          </Suspense>
        ) : activeKind === 'Descobrir' ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <SurprisePickerView
              profileId={activeProfile.id}
              profiles={profiles}
              localCatalog={catalog}
              onlineTrending={homeTrendingOnline}
              onPlayLocal={playLibraryItem}
              onOpenLocalDetails={(target) => setSelectedShow(target)}
              onOpenOnlineItem={(item) => setActiveAddonItem(item)}
              onToggleWatchlist={(target) => void toggleWatchlist(target)}
            />
          </Suspense>
        ) : activeKind === 'Online' ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <OnlineCatalogView
              profileId={activeProfile.id}
              isAdmin={Boolean(activeProfile.isAdmin)}
              localCatalog={catalog}
              onPlayStream={(media) => setSelectedMedia(media)}
              onPlayLocal={(localItem) => playLibraryItem(localItem)}
              onOpenItem={(item) => setActiveAddonItem(item)}
              onOpenCalendar={() => setActiveKind('Calendário')}
              onOpenAddonsManager={() => {
                setSelectedShow(null)
                setAdminTab('addons')
                setAdminOpen(true)
              }}
            />
          </Suspense>
        ) : catalogLoading ? (
          <CatalogSkeleton />
        ) : selectedShow ? (
          <Suspense fallback={<CatalogSkeleton />}>
            <ShowDetailView
              show={selectedShow}
              library={catalog}
              profileId={activeProfile.id}
              profiles={profiles}
              isAdmin={Boolean(activeProfile.isAdmin)}
              onBack={() => setSelectedShow(null)}
              onPlayMedia={(media) => setSelectedMedia(media)}
              onPlayItem={playLibraryItem}
              onOpenDetails={(item) => setSelectedShow(item)}
              onOpenAddonItem={(item) => setActiveAddonItem(item)}
              onToggleWatchlist={(item) => void toggleWatchlist(item)}
              onSearchArtwork={(item) => void triggerArtworkSearch(item)}
              onCatalogUpdated={refreshCatalogAndSources}
              onArchived={() => {
                setSelectedShow(null)
                refreshCatalogAndSources()
              }}
            />
          </Suspense>
        ) : isFilteredView ? (
          <section className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="m-0 text-xl font-bold text-[var(--sc-text-primary)]">
                {activeKind === 'Todos'
                  ? 'Resultados'
                  : activeKind === 'Local'
                    ? 'Acervo Local'
                    : activeKind === 'Continuar'
                      ? 'Continuar assistindo'
                      : activeKind === 'Filme'
                        ? 'Filmes'
                        : 'Séries'}
                {activeGenre !== 'Todos' ? ` · ${translateGenre(activeGenre)}` : ''}
              </h1>
              <span className="text-xs text-[var(--sc-text-muted)]">
                Capa reproduz · ⓘ abre detalhes
              </span>
            </div>

            {activeKind === 'Local' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'Filme', label: 'Filmes' },
                    { id: 'Série', label: 'Séries' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setLocalSubTab(sub.id)}
                    className={`rounded-[var(--sc-radius-sm)] border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      localSubTab === sub.id
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
                {safLibraryAvailable && (
                  <>
                  <button
                    type="button"
                    onClick={pickSafFolder}
                    title={safFolder ? `Pasta atual: ${safFolder}` : 'Escolher uma pasta do aparelho'}
                    className="ml-auto rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/50 bg-[var(--sc-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--sc-accent-text)] transition hover:border-[var(--sc-accent)] cursor-pointer"
                  >
                    {safFolder ? `Pasta: ${safFolder}` : 'Escolher pasta do celular'}
                  </button>
                  {safFolder && (
                    <button
                      type="button"
                      onClick={() => void forgetSafFolder()}
                      className="rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--sc-text-secondary)] cursor-pointer"
                    >
                      Remover pasta
                    </button>
                  )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setActiveKind('Calendário')}
                  className={`${safLibraryAvailable ? '' : 'ml-auto '}rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--sc-text-secondary)] transition hover:border-[var(--sc-accent)] hover:text-[var(--sc-text-primary)] cursor-pointer`}
                >
                  Calendário de Séries
                </button>
              </div>
            )}

            {activeKind === 'Local' && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Atalhos de contexto">
                <span className="text-[11px] font-semibold tracking-wide text-[var(--sc-text-muted)] uppercase">
                  Atalhos
                </span>
                {(
                  [
                    { id: 'today', label: 'Para ver hoje' },
                    { id: 'short', label: 'Curtos' },
                    { id: 'recent', label: 'Recém-adicionados' },
                    { id: 'classic', label: 'Clássicos' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={quickContext === chip.id}
                    onClick={() => setQuickContext((prev) => (prev === chip.id ? 'none' : chip.id))}
                    className={`rounded-[var(--sc-radius-sm)] border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      quickContext === chip.id
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            {activeKind === 'Continuar' && unifiedContinueItems.length > 0 && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                {unifiedContinueItems.map((entry) => (
                  <div
                    key={entry.key}
                    className="group relative overflow-hidden rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-left transition hover:border-[var(--sc-accent)]/60"
                  >
                    <button
                      type="button"
                      onClick={() => handleUnifiedSelect(entry)}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="relative aspect-[2/3] w-full bg-black/50">
                        {entry.poster ? (
                          <img
                            src={entry.poster}
                            alt={entry.title}
                            className="h-full w-full object-cover transition group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center p-2 text-center text-xs text-[var(--sc-text-muted)]">
                            {entry.title}
                          </div>
                        )}
                        <span className="absolute top-2 left-2 rounded-[var(--sc-radius-sm)] bg-black/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {entry.source === 'local' ? 'Local' : 'Online'}
                        </span>
                        <div className="absolute right-0 bottom-0 left-0 h-1 bg-white/20">
                          <div className="h-full bg-[var(--sc-accent)]" style={{ width: `${entry.progressPct ?? 0}%` }} />
                        </div>
                      </div>
                      <div className="p-2.5">
                        <p className="m-0 truncate text-xs font-semibold text-[var(--sc-text-primary)]">{entry.title}</p>
                        <p className="m-0 mt-0.5 truncate text-[11px] text-[var(--sc-text-muted)]">{entry.subtitle}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover ${entry.title} de Continue assistindo`}
                      onClick={() => handleRemoveUnifiedContinue(entry)}
                      className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-[var(--sc-radius-sm)] bg-black/80 text-white/90 opacity-0 transition group-hover:opacity-100 hover:bg-red-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {(activeKind === 'Continuar' ? unifiedContinueItems.length === 0 : filteredItems.length === 0) &&
            !(query.trim().length >= 2 && (addonSearching || addonSearchResults.length > 0)) ? (
              <div className="flex flex-col items-center gap-3 rounded-[var(--sc-radius-xl)] border border-dashed border-white/15 p-12 text-center text-sm text-[var(--sc-text-muted)]">
                <p className="m-0">
                  {activeKind === 'Continuar'
                    ? 'Você ainda não começou a assistir nenhum título neste perfil. Dê o play em um filme ou série para continuar daqui depois.'
                    : catalog.length === 0 && activeKind === 'Local'
                      ? 'Nenhum vídeo encontrado neste aparelho ainda. Toque em "Escanear vídeos do aparelho" abaixo — o Savano Cine lê a galeria local sem precisar do PC.'
                      : 'Nenhum título encontrado para os filtros atuais.'}
                </p>
                {catalog.length === 0 && (activeKind === 'Local' || activeKind === 'Todos') && (deviceLibraryAvailable || isLocalPlatform) && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void scanDeviceLibrary()}
                      disabled={deviceScanning}
                      className="rounded-full bg-[var(--sc-accent)] px-4 py-2 text-xs font-bold text-[var(--sc-accent-ink)] hover:bg-[var(--sc-accent-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      {deviceScanning ? 'Escaneando...' : 'Escanear vídeos do aparelho'}
                    </button>
                    {isLocalPlatform && (
                      <button
                        type="button"
                        onClick={openAndroidSettings}
                        className="rounded-full border border-[var(--sc-border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--sc-text-secondary)] cursor-pointer"
                      >
                        Permissões do Android
                      </button>
                    )}
                  </div>
                )}
                {activeKind === 'Continuar' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveKind('Todos')
                      goHome()
                    }}
                    className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90 cursor-pointer"
                  >
                    Explorar catálogo
                  </button>
                )}
              </div>
            ) : query.trim().length > 0 && filteredItems.length > 0 ? (
              <div className="space-y-6">
                {(['Filme', 'Série'] as const).map((kindGroup) => {
                  const groupItems = filteredItems.filter((item) => item.kind === kindGroup)
                  if (groupItems.length === 0) return null
                  return (
                    <div key={kindGroup} className="space-y-3">
                      <h2 className="m-0 text-sm font-bold text-[var(--sc-text-primary)]">
                        {kindGroup === 'Filme' ? 'Filmes' : 'Séries'} <span className="sc-tabular text-[var(--sc-text-muted)]">({groupItems.length})</span>
                      </h2>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                        {groupItems.map((item) => (
                          <MediaCard
                            key={item.id}
                            item={item}
                            onPlay={playLibraryItem}
                            onOpenDetails={(target) => setSelectedShow(target)}
                            onToggleWatchlist={(target) => void toggleWatchlist(target)}
                          />
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (activeKind === 'Filme' || activeKind === 'Série') && query.trim().length === 0 ? (
              <div className="space-y-8">
                {(() => {
                  const genreBuckets = new Map<string, LibraryItem[]>()
                  for (const item of filteredItems) {
                    for (const rawGenre of item.genres || []) {
                      const g = translateGenre(rawGenre)
                      if (!genreBuckets.has(g)) genreBuckets.set(g, [])
                      genreBuckets.get(g)!.push(item)
                    }
                  }
                  const topGenres = [...genreBuckets.entries()]
                    .filter(([, list]) => list.length >= 2)
                    .sort((a, b) => b[1].length - a[1].length)
                    .slice(0, 5)
                  return (
                    <>
                      {topGenres.map(([genreLabel, genreItems]) => (
                        <MediaCarousel
                          key={`kind-genre-${genreLabel}`}
                          title={`${genreLabel} (Acervo Local)`}
                          items={genreItems}
                          onPlay={playLibraryItem}
                          onOpenDetails={(target) => setSelectedShow(target)}
                          onToggleWatchlist={(target) => void toggleWatchlist(target)}
                        />
                      ))}
                      <div className="space-y-3">
                        <h2 className="m-0 text-base font-bold text-[var(--sc-text-primary)]">
                          Todo o Acervo Local ({filteredItems.length})
                        </h2>
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                          {filteredItems.map((item) => (
                            <MediaCard
                              key={item.id}
                              item={item}
                              onPlay={playLibraryItem}
                              onOpenDetails={(target) => setSelectedShow(target)}
                              onToggleWatchlist={(target) => void toggleWatchlist(target)}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )
                })()}

                <div className="space-y-6 border-t border-[var(--sc-border-subtle)] pt-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="m-0 text-base font-bold text-[var(--sc-text-primary)]">
                      {activeKind === 'Filme' ? 'Filmes nos Addons (Online)' : 'Séries nos Addons (Online)'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveKind('Online')}
                      className="text-xs font-semibold text-[var(--sc-accent-text)] hover:underline cursor-pointer"
                    >
                      Explorar tudo no Acervo Online →
                    </button>
                  </div>
                  {kindAddonLoading ? (
                    <SavanoLoader label="Carregando catálogos dos addons..." />
                  ) : kindAddonSections.length === 0 ? (
                    <p className="m-0 text-xs text-[var(--sc-text-muted)]">
                      Nenhum catálogo online disponível nos addons ativos para esta categoria.
                    </p>
                  ) : (
                    kindAddonSections.map((section) => (
                      <AddonCarouselRow
                        key={section.key}
                        title={section.title}
                        items={section.items}
                        onSelect={(item) => setActiveAddonItem(item)}
                      />
                    ))
                  )}
                </div>
              </div>
            ) : filteredItems.length > 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    onPlay={playLibraryItem}
                    onOpenDetails={(target) => setSelectedShow(target)}
                    onToggleWatchlist={(target) => void toggleWatchlist(target)}
                  />
                ))}
              </div>
            ) : null}
            {query.trim().length >= 2 && addonSearching && (
              <div className="mt-4 border-t border-[var(--sc-border-subtle)] pt-5">
                <SavanoLoader label="Buscando nos addons..." />
              </div>
            )}
            {query.trim().length >= 2 && !addonSearching && addonSearchResults.length > 0 && (
              <div className="mt-4 space-y-5">
                {[
                  {
                    key: 'movie',
                    label: 'Filmes',
                    items: addonSearchResults.filter((item) => item.type === 'movie'),
                  },
                  {
                    key: 'series',
                    label: 'Séries',
                    items: addonSearchResults.filter((item) => item.type !== 'movie'),
                  },
                ].map((group) =>
                  group.items.length === 0 ? null : (
                    <div key={group.key} className="space-y-3">
                      <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-[var(--sc-text-secondary)]">
                        {group.label} ({group.items.length})
                      </h3>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                        {group.items.map((item) => (
                          <button
                            key={`addon-${item.type}-${item.id}`}
                            type="button"
                            onClick={() =>
                              setActiveAddonItem({
                                id: item.id,
                                type: item.type,
                                name: item.name,
                                poster: item.poster,
                                description: item.description || '',
                                releaseInfo: item.releaseInfo,
                              })
                            }
                            className="group overflow-hidden rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-left transition hover:border-white/30 cursor-pointer"
                          >
                            <div className="relative aspect-[2/3] w-full bg-black/50">
                              {item.poster ? (
                                <img
                                  src={item.poster}
                                  alt={item.name}
                                  className="h-full w-full object-cover transition group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-[var(--sc-text-muted)]">
                                  Sem capa
                                </div>
                              )}
                              <span className="absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                {item.type === 'movie' ? 'Filme' : item.type === 'anime' ? 'Anime' : 'Série'}
                              </span>
                            </div>
                            <div className="p-2.5">
                              <p className="truncate text-xs font-semibold text-[var(--sc-text-primary)]">{item.name}</p>
                              <p className="truncate text-[11px] text-[var(--sc-text-muted)]">
                                {item.addonName}{item.releaseInfo ? ` · ${item.releaseInfo}` : ''}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="flex flex-col gap-9">
            <HeroCarousel
              items={heroSlides}
              onPlay={(target) => {
                const online = onlineHeroLookup.get(target.id)
                if (online) {
                  setActiveAddonItem(online)
                  return
                }
                playLibraryItem(target)
              }}
              onOpenDetails={(target) => {
                const online = onlineHeroLookup.get(target.id)
                if (online) {
                  setActiveAddonItem(online)
                  return
                }
                setSelectedShow(target)
              }}
              onToggleWatchlist={(target) => void toggleWatchlist(target)}
            />

            <UnifiedCarouselRow
              title="Continue assistindo"
              subtitle="Retome títulos locais e online de onde parou"
              items={unifiedContinueItems}
              onSelect={handleUnifiedSelect}
              onRemove={handleRemoveUnifiedContinue}
            />

            {homeTrendingOnline.length > 0 && (
              <AddonCarouselRow
                title="Em alta nos Addons (Online)"
                subtitle={
                  hasStreamSource
                    ? 'Destaques populares dos seus addons ativos'
                    : 'Catálogo dos addons. Instale uma fonte de vídeo para poder assistir.'
                }
                items={homeTrendingOnline.map((item) => ({
                  ...item,
                  description: item.description || '',
                }))}
                onSelect={(item) => setActiveAddonItem(item)}
                actionLabel="Ver tudo →"
                onAction={() => setActiveKind('Online')}
                unavailableLabel={hasStreamSource ? undefined : 'Sem fonte'}
              />
            )}

            <UnifiedCarouselRow
              title="Recomendados para você"
              subtitle="Seleção personalizada do acervo local e online para o seu perfil"
              items={unifiedRecommendedItems}
              onSelect={handleUnifiedSelect}
            />

            {(() => {
              const sagas = [
                { key: 'narnia', title: 'Saga As Crônicas de Nárnia', match: /n[áa]rnia/i },
                { key: 'spider', title: 'Coleção Homem-Aranha', match: /homem[- ]aranha|spider[- ]man/i },
                { key: 'maze', title: 'Trilogia Maze Runner', match: /maze runner/i },
                { key: 'guardians', title: 'Guardiões da Galáxia', match: /guardi[õo]es da gal[áa]xia/i },
              ]
              return sagas.map((saga) => {
                const sagaItems = visibleCatalog
                  .filter((item) => saga.match.test(item.title))
                  .sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title, 'pt-BR'))
                if (sagaItems.length < 2) return null
                const watchedInSaga = sagaItems.filter((item) => (item.progress ?? 0) >= 90).length
                return (
                  <MediaCarousel
                    key={saga.key}
                    title={saga.title}
                    subtitle={`${watchedInSaga}/${sagaItems.length} assistidos · ordem cronológica`}
                    items={sagaItems}
                    onPlay={playLibraryItem}
                    onOpenDetails={(target) => setSelectedShow(target)}
                    onToggleWatchlist={(target) => void toggleWatchlist(target)}
                  />
                )
              })
            })()}

            <MediaCarousel
              title="Minha lista"
              subtitle="Seus títulos salvos neste perfil"
              items={watchlistItems}
              onPlay={playLibraryItem}
              onOpenDetails={(target) => setSelectedShow(target)}
              onToggleWatchlist={(target) => void toggleWatchlist(target)}
            />

            <MediaCarousel
              title="Filmes no catálogo"
              items={moviesRow}
              onPlay={playLibraryItem}
              onOpenDetails={(target) => setSelectedShow(target)}
              onToggleWatchlist={(target) => void toggleWatchlist(target)}
            />

            <MediaCarousel
              title="Séries e animações"
              items={seriesRow}
              onPlay={playLibraryItem}
              onOpenDetails={(target) => setSelectedShow(target)}
              onToggleWatchlist={(target) => void toggleWatchlist(target)}
            />

            {genreCarousels.map((row) => (
              <MediaCarousel
                key={row.genre}
                title={row.label}
                items={row.items}
                onPlay={playLibraryItem}
                onOpenDetails={(target) => setSelectedShow(target)}
                onToggleWatchlist={(target) => void toggleWatchlist(target)}
              />
            ))}
          </div>
        )}

        <AppFooter sources={sources} version={__APP_VERSION__} />
      </main>
        </>
      )}

      {selectedMedia && (
        <Suspense fallback={null}>
          <VideoPlayer
            key={selectedMedia.url}
            media={selectedMedia}
            profileId={activeProfile.id}
            isAdmin={isActiveAdmin}
            isKids={Boolean(activeProfile.isKids)}
            capabilities={playerCapabilities}
            onPlayNext={(next) => setSelectedMedia(next)}
            onClose={() => {
              setSelectedMedia(null)
              window.setTimeout(() => refreshCatalogAndSources(), 250)
            }}
          />
        </Suspense>
      )}

      {pinLocked && (
        <PinGate
          onUnlocked={() => {
            setPinLocked(false)
            refreshCatalogAndSources()
          }}
        />
      )}

      {!pinLocked && profileGateOpen && !profileEditorOpen && (
        <ProfileGate
          profiles={profiles}
          backdropUrl={heroItems[0]?.artwork.bannerUrl || heroItems[0]?.artwork.posterUrl}
          onSelectProfile={(id) => handleProfileChange(id)}
          onAddProfile={() => {
            setEditingProfile(undefined)
            setProfileEditorOpen(true)
          }}
          onEditProfile={(profile) => {
            if (profile?.hasPassword && !unlockedProfiles.has(profile.id)) {
              setPendingUnlockProfile(profile)
              setUnlockPassword('')
              setUnlockError('')
              return
            }
            setEditingProfile(profile)
            setProfileEditorOpen(true)
          }}
        />
      )}

      {pendingUnlockProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Desbloquear perfil ${pendingUnlockProfile.name}`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault()
              setUnlockError('')
              try {
                const res = await fetchWithTimeout(`/api/profiles/${encodeURIComponent(pendingUnlockProfile.id)}/unlock`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ password: unlockPassword }),
                })
                const data = await res.json().catch(() => null)
                if (!res.ok) {
                  setUnlockError(data?.error || 'Senha incorreta.')
                  return
                }
                const unlockedId = pendingUnlockProfile.id
                setUnlockedProfiles((prev) => new Set(prev).add(unlockedId))
                setPendingUnlockProfile(null)
                setUnlockPassword('')
                void completeProfileSwitch(unlockedId)
              } catch {
                setUnlockError('Falha ao validar senha do perfil.')
              }
            }}
            className="w-full max-w-sm space-y-4 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-6 text-[var(--sc-text-primary)] shadow-[var(--sc-shadow-modal)]"
          >
            <h2 className="m-0 text-lg font-bold">Senha do perfil: {pendingUnlockProfile.name}</h2>
            <input
              type="password"
              autoFocus
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder="Digite a senha deste perfil"
              className="w-full rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3.5 py-2 text-sm text-[var(--sc-text-primary)] outline-none focus:border-[var(--sc-accent)]"
            />
            {unlockError ? <p className="text-xs text-red-400">{unlockError}</p> : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingUnlockProfile(null)}
                className="min-h-10 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-transparent px-4 py-2 text-xs font-semibold text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-[var(--sc-radius-md)] bg-[var(--sc-accent)] px-4 py-2 text-xs font-bold text-[var(--sc-accent-ink)] hover:bg-[var(--sc-accent-hover)] cursor-pointer"
              >
                Desbloquear
              </button>
            </div>
          </form>
        </div>
      )}

      <ProfileModal
        key={editingProfile?.id ?? (profileEditorOpen ? 'new' : 'closed')}
        open={profileEditorOpen}
        profile={editingProfile}
        canDelete={profiles.length > 1}
        onClose={() => setProfileEditorOpen(false)}
        onSaved={(savedId) => {
          refreshProfiles()
          handleProfileChange(savedId)
        }}
        onDeleted={(deletedId) => {
          refreshProfiles()
          if (deletedId === activeProfileId) {
            const fallback = profiles.find((p) => p.id !== deletedId)?.id ?? 'profile-admin'
            handleProfileChange(fallback)
          }
        }}
      />

      <UnlockGuideModal
        open={unlockGuideOpen}
        onClose={() => setUnlockGuideOpen(false)}
        addonCount={installedAddonCount}
        hasStreamSource={hasStreamSource}
        hasLocalMedia={catalog.length > 0 || Boolean(safFolder)}
        hasProfileProtection={Boolean(activeProfile.hasPassword)}
        isAdmin={isActiveAdmin}
        localMode={playerCapabilities?.mode === 'android-local'}
        serverUrl={typeof window !== 'undefined' ? window.location.origin : undefined}
        onOpenAddons={() => {
          setUnlockGuideOpen(false)
          if (!isActiveAdmin) {
            setSettingsOpen(true)
            return
          }
          setAdminTab('addons')
          setAdminOpen(true)
        }}
        onOpenPreferences={() => {
          setUnlockGuideOpen(false)
          setSettingsOpen(true)
        }}
      />
      <ProfileSettingsModal
        open={settingsOpen}
        profileId={activeProfile.id}
        profileName={activeProfile.name}
        onClose={() => setSettingsOpen(false)}
      />
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        catalog={catalog}
        isAdmin={isActiveAdmin}
        theme={effectiveTheme}
        onSelectKind={(nextKind) => {
          setAdminOpen(false)
          setActiveAddonItem(null)
          setActiveKind(nextKind)
          goHome()
        }}
        onOpenDetails={(item) => {
          setAdminOpen(false)
          setActiveAddonItem(null)
          setSelectedShow(item)
        }}
        onPlayItem={playLibraryItem}
        onOpenAdmin={() => {
          if (!isActiveAdmin) return
          setActiveAddonItem(null)
          setSelectedShow(null)
          setAdminTab(playerCapabilities?.mode === 'android-local' ? 'addons' : 'review')
          setAdminOpen(true)
        }}
        onOpenPreferences={() => setSettingsOpen(true)}
        onToggleTheme={() => setTheme(effectiveTheme === 'dark' ? 'light' : 'dark')}
        onToggleTvMode={() => {
          const current = localStorage.getItem('savano-cine-tv-mode') === '1'
          const next = !current
          localStorage.setItem('savano-cine-tv-mode', next ? '1' : '0')
          if (next) document.documentElement.setAttribute('data-tv', 'true')
          else document.documentElement.removeAttribute('data-tv')
        }}
        onRefreshCatalog={() => void fetchWithTimeout('/api/catalog/refresh', { method: 'POST' })}
        onStartTour={() => setTourOpen(true)}
      />
      {profileFading && <SavanoLoader fullscreen label="Trocando perfil..." />}
      <OnboardingTour
        open={tourOpen}
        onClose={() => {
          setTourOpen(false)
          if (activeProfile?.id) {
            setProfiles((prev) =>
              prev.map((p) => (p.id === activeProfile.id ? { ...p, tourCompleted: true } : p)),
            )
            try {
              localStorage.setItem(`savano-cine-tour-done:${activeProfile.id}`, '1')
            } catch {
              // ignore storage quota errors
            }
            void fetchWithTimeout(`/api/profiles/${encodeURIComponent(activeProfile.id)}/tour`, {
              method: 'POST',
            }).catch(() => undefined)
          }
        }}
      />
    </div>
  )
}

export default App
