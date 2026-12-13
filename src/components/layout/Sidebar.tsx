import {
  Check,
  ChevronDown,
  Download,
  FolderPlus,
  Gamepad2,
  Globe,
  HardDrive,
  HelpCircle,
  Home,
  KeyRound,
  Lock,
  Menu,
  Palette,
  Pencil,
  PlayCircle,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tv,
  Users,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { MediaSource, Profile } from '../../domain/catalog'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { getAvatarStyle } from '../../domain/uiHelpers'
import { SavanoLogo } from '../ui/SavanoLogo'

type SidebarKind = 'Todos' | 'Local' | 'Online' | 'Filme' | 'Série' | 'Continuar' | 'Descobrir' | 'Social' | 'Calendário'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type SidebarProps = {
  sources: MediaSource[]
  sourcesError: string
  activeProfile: Profile
  profiles: Profile[]
  activeKind: SidebarKind
  onSelectKind: (kind: SidebarKind) => void
  onSelectProfile: (profileId: string) => void
  onOpenProfileEditor: (profile?: Profile) => void
  onOpenPreferences?: () => void
  onOpenUnlockGuide?: () => void
  onOpenCommandPalette?: () => void
  onGoHome: () => void
  onOpenAdmin: () => void
  onOpenAddons: () => void
  onStartTour?: () => void
  adminActive: boolean
  addonsActive?: boolean
  onRefreshCatalog: () => void
  onSourceAdded: () => void
  refreshing: boolean
  refreshStatus: string
  adminBadgeCount: number
  gamepadConnected?: boolean
  theme: 'dark' | 'light' | 'momolada'
  onChangeTheme: (theme: 'dark' | 'light' | 'momolada') => void
  localMode?: boolean
}

/**
 * Floating "Cabine 35mm Savano" Topbar + Expandable Cabin Menu + Mobile Physical Drawer.
 * Replaces the heavy 256px SaaS sidebar while keeping 100% of profile, theme, TV, and source controls.
 */
export function Sidebar({
  sources,
  sourcesError,
  activeProfile,
  profiles,
  activeKind,
  onSelectKind,
  onSelectProfile,
  onOpenProfileEditor,
  onOpenPreferences,
  onOpenCommandPalette,
  onGoHome,
  onOpenAdmin,
  onOpenAddons,
  onStartTour,
  onOpenUnlockGuide,
  adminActive,
  addonsActive,
  onRefreshCatalog,
  onSourceAdded,
  refreshing,
  refreshStatus,
  adminBadgeCount,
  gamepadConnected,
  theme,
  onChangeTheme,
  localMode = false,
}: SidebarProps) {
  const [cabinOpen, setCabinOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [addingSource, setAddingSource] = useState(false)
  const [sourceName, setSourceName] = useState('')
  const [sourcePath, setSourcePath] = useState('')
  const [sourceStatus, setSourceStatus] = useState('')
  const [savingSource, setSavingSource] = useState(false)
  const [brokenAvatarUrls, setBrokenAvatarUrls] = useState<Set<string>>(() => new Set())
  const [scrolled, setScrolled] = useState(false)
  const [tvMode, setTvMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    const active = localStorage.getItem('savano-cine-tv-mode') === '1'
    if (active) document.documentElement.setAttribute('data-tv', 'true')
    return active
  })
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const cabinContainerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  }, [])

  useEffect(() => {
    if (!cabinOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (cabinContainerRef.current && !cabinContainerRef.current.contains(event.target as Node)) {
        setCabinOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCabinOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [cabinOpen])

  const markAvatarBroken = (url: string) => {
    setBrokenAvatarUrls((prev) => {
      if (prev.has(url)) return prev
      const next = new Set(prev)
      next.add(url)
      return next
    })
  }

  const activeStyle = getAvatarStyle(activeProfile.avatarKey)
  const canUseMomolada = activeProfile.id === 'profile-family'
  const onlineCount = sources.filter((source) => source.status === 'online').length

  async function submitSource(event: FormEvent) {
    event.preventDefault()
    if (!sourcePath.trim()) return
    setSavingSource(true)
    setSourceStatus('')
    try {
      const response = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: sourceName.trim() || undefined, path: sourcePath.trim() }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setSourceStatus(body?.error || 'Não foi possível cadastrar a fonte.')
        return
      }
      setSourceName('')
      setSourcePath('')
      setAddingSource(false)
      setSourceStatus('Fonte cadastrada.')
      onSourceAdded()
    } catch {
      setSourceStatus('API indisponível para cadastrar fonte.')
    } finally {
      setSavingSource(false)
    }
  }

  const navItems = [
    { key: 'Todos' as const, label: 'Início', shortLabel: 'Início', icon: Home },
    { key: 'Continuar' as const, label: 'Continuar assistindo', shortLabel: 'Continuar', icon: PlayCircle },
    { key: 'Local' as const, label: 'Acervo Local', shortLabel: 'Local', icon: HardDrive },
    { key: 'Online' as const, label: 'Acervo Online', shortLabel: 'Online', icon: Globe },
    { key: 'Descobrir' as const, label: 'Me Surpreenda', shortLabel: 'Me Surpreenda', icon: Sparkles },
    { key: 'Social' as const, label: 'Comunidade', shortLabel: 'Comunidade', icon: Users },
  ].filter((item) => !localMode || (item.key !== 'Descobrir' && item.key !== 'Social'))

  const renderCabinPanelContent = (isMobile = false) => (
    <div className="flex flex-col gap-3">
      {/* Active Profile Switcher */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((value) => !value)}
          className="flex w-full items-center gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-2.5 text-left transition hover:border-[var(--sc-border-strong)] cursor-pointer"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--sc-radius-sm)] text-sm font-bold text-white"
            style={{ background: activeStyle.background }}
          >
            {activeStyle.imageUrl && !brokenAvatarUrls.has(activeStyle.imageUrl) ? (
              <img
                src={activeStyle.imageUrl}
                alt={activeProfile.name}
                className="h-full w-full object-cover"
                onError={() => markAvatarBroken(activeStyle.imageUrl!)}
              />
            ) : (
              activeStyle.badge
            )}
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-sm font-semibold text-[var(--sc-text-primary)]">
              {activeProfile.name}
            </strong>
            <span className="block text-[11px] text-[var(--sc-text-muted)]">Trocar perfil</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--sc-text-muted)] transition-transform ${
              profileMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {profileMenuOpen && (
          <div className="flex flex-col gap-1 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-2">
            <p className="m-0 px-2 py-1 text-xs font-semibold text-[var(--sc-text-secondary)]">
              Perfis disponíveis
            </p>
            {profiles.map((profile) => {
              const style = getAvatarStyle(profile.avatarKey)
              const selected = profile.id === activeProfile.id
              return (
                <div key={profile.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProfile(profile.id)
                      setProfileMenuOpen(false)
                      if (isMobile) setMobileDrawerOpen(false)
                      else setCabinOpen(false)
                    }}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-left text-xs transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--sc-accent-soft)] text-[var(--sc-text-primary)] font-semibold'
                        : 'text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface-hover)] hover:text-[var(--sc-text-primary)]'
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded text-[11px] font-bold text-white"
                      style={{ background: style.background }}
                    >
                      {style.imageUrl && !brokenAvatarUrls.has(style.imageUrl) ? (
                        <img
                          src={style.imageUrl}
                          alt={profile.name}
                          className="h-full w-full object-cover"
                          onError={() => markAvatarBroken(style.imageUrl!)}
                        />
                      ) : (
                        style.badge
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 truncate">
                        <span className="truncate">{profile.name}</span>
                        {profile.hasPassword && <Lock className="h-3 w-3 shrink-0 text-[var(--sc-accent-text)]" />}
                      </span>
                      <span className="sc-tabular block text-[10px] text-[var(--sc-text-muted)]">
                        {profile.watchedCount ?? 0} assistido(s)
                      </span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sc-accent-text)]" />}
                  </button>
                  {(profile.id === activeProfile.id || (!profile.hasPassword && !profile.isAdmin)) && (
                    <button
                      type="button"
                      title={`Editar ${profile.name}`}
                      onClick={() => {
                        onOpenProfileEditor(profile)
                        setProfileMenuOpen(false)
                        setCabinOpen(false)
                        setMobileDrawerOpen(false)
                      }}
                      className="flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-[var(--sc-radius-sm)] text-[var(--sc-text-muted)] hover:bg-[var(--sc-bg-surface-hover)] hover:text-[var(--sc-text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )
            })}
            <button
              type="button"
              onClick={() => {
                onOpenProfileEditor(undefined)
                setProfileMenuOpen(false)
                setCabinOpen(false)
                setMobileDrawerOpen(false)
              }}
              className="mt-1 flex items-center gap-2 rounded-[var(--sc-radius-sm)] border border-dashed border-[var(--sc-border-subtle)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar perfil
            </button>
          </div>
        )}
      </div>

      {/* Theme, TV Mode & Preferences */}
      <div
        data-tour="profile-theme"
        className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-2.5 py-2.5"
      >
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sc-text-secondary)]">
          <Palette className="h-3.5 w-3.5" />
          <span>Tema</span>
        </div>
        <div className={`grid gap-1 ${canUseMomolada ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {[
            { id: 'dark' as const, label: 'Escuro' },
            { id: 'light' as const, label: 'Claro' },
            ...(canUseMomolada ? [{ id: 'momolada' as const, label: 'Momolada' }] : []),
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeTheme(opt.id)}
              className={`rounded-[var(--sc-radius-sm)] px-1.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                theme === opt.id
                  ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                  : 'bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !tvMode
            setTvMode(next)
            localStorage.setItem('savano-cine-tv-mode', next ? '1' : '0')
            if (next) document.documentElement.setAttribute('data-tv', 'true')
            else document.documentElement.removeAttribute('data-tv')
          }}
          className={`mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
            tvMode
              ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
              : 'border-transparent bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
          }`}
        >
          <Tv className="h-3.5 w-3.5" />
          <span>{tvMode ? 'Modo Smart TV: Ativo' : 'Ativar Modo Smart TV'}</span>
        </button>

        {onOpenUnlockGuide && (
          <button
            type="button"
            onClick={() => {
              setCabinOpen(false)
              setMobileDrawerOpen(false)
              onOpenUnlockGuide()
            }}
            className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] px-2 py-1.5 text-[11px] font-semibold text-[var(--sc-accent-text)] transition hover:border-[var(--sc-accent)] cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Como desbloquear recursos
          </button>
        )}

        {onOpenPreferences && (
          <button
            type="button"
            onClick={() => {
              setCabinOpen(false)
              setMobileDrawerOpen(false)
              onOpenPreferences()
            }}
            className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border border-transparent bg-[var(--sc-bg-elevated)] px-2 py-1.5 text-[11px] font-semibold text-[var(--sc-text-secondary)] transition hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Preferências do perfil</span>
          </button>
        )}

        {installPrompt && (
          <button
            type="button"
            onClick={() => {
              void installPrompt.prompt().then(() => setInstallPrompt(null))
            }}
            className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] px-2 py-1.5 text-[11px] font-semibold text-[var(--sc-accent-text)] transition hover:opacity-90 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Instalar App</span>
          </button>
        )}
      </div>

      {gamepadConnected && (
        <div className="flex items-center gap-2 rounded-[var(--sc-radius-md)] border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300">
          <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
          <span>Controle conectado</span>
        </div>
      )}

      {/* Sources Status */}
      <div className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="sc-tabular text-xs font-semibold text-[var(--sc-text-primary)]">
            {sourcesError ? 'API indisponível' : `${onlineCount}/${sources.length} fonte(s)`}
          </span>
          <span
            className={`h-2 w-2 rounded-full ${
              sourcesError ? 'bg-red-500' : onlineCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
        </div>
        <div className="mt-1.5 flex flex-col gap-1">
          {sources.map((source) => (
            <div key={source.id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate text-[var(--sc-text-secondary)]">{source.name}</span>
              <span className="sc-tabular shrink-0 text-[var(--sc-text-muted)]">{source.itemCount}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Refresh, Add Source & Tutorial */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={refreshing}
          onClick={onRefreshCatalog}
          className="flex flex-1 items-center gap-1.5 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {refreshing ? 'Atualizando...' : 'Atualizar'}
        </button>
        {!localMode && (
          <button
            type="button"
            onClick={() => setAddingSource((value) => !value)}
            title="Adicionar fonte"
            className="flex items-center gap-1 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Fonte
          </button>
        )}
        {onStartTour && (
          <button
            type="button"
            onClick={() => {
              setCabinOpen(false)
              setMobileDrawerOpen(false)
              onStartTour()
            }}
            title="Rever tutorial passo a passo"
            className="flex items-center gap-1 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-accent-text)] cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Tutorial
          </button>
        )}
      </div>

      {addingSource && !localMode && (
        <form
          className="flex flex-col gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-2.5"
          onSubmit={submitSource}
        >
          <input
            value={sourceName}
            onChange={(event) => setSourceName(event.target.value)}
            placeholder="Nome (opcional)"
            className="h-9 rounded border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-2 text-xs text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
          />
          <input
            value={sourcePath}
            onChange={(event) => setSourcePath(event.target.value)}
            placeholder="Pasta ou URL"
            required
            className="h-9 rounded border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-2 text-xs text-[var(--sc-text-primary)] focus:border-[var(--sc-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingSource}
            className="h-9 rounded bg-[var(--sc-accent)] text-xs font-semibold text-[var(--sc-accent-ink)] hover:bg-[var(--sc-accent-hover)] cursor-pointer"
          >
            {savingSource ? 'Salvando...' : 'Salvar fonte'}
          </button>
        </form>
      )}
      {sourceStatus && <p className="m-0 px-2 text-[11px] text-[var(--sc-text-secondary)]">{sourceStatus}</p>}
      {refreshStatus && <p className="m-0 px-2 text-[11px] text-[var(--sc-text-muted)]">{refreshStatus}</p>}
    </div>
  )

  return (
    <>
      {/* Mobile / Tablet Compact Topbar */}
      <header className="sticky top-0 z-40 flex w-full items-center justify-between gap-3 border-b border-[var(--sc-border-subtle)] bg-[var(--sc-bg-glass)] px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Abrir menu"
            data-tour="mobile-menu"
            className="flex h-11 w-11 items-center justify-center rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2 border-0 bg-transparent p-0 text-left cursor-pointer"
          >
            <SavanoLogo size={32} />
            <span className="text-sm font-bold tracking-tight text-[var(--sc-text-primary)]">
              Savano Cine
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Abrir busca rápida"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label={`Perfil ativo: ${activeProfile.name}`}
            data-tour="profile-theme"
            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] cursor-pointer"
            style={{ background: activeStyle.background }}
          >
            {activeStyle.imageUrl && !brokenAvatarUrls.has(activeStyle.imageUrl) ? (
              <img src={activeStyle.imageUrl} alt={activeProfile.name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-bold text-white">{activeProfile.name.slice(0, 1).toUpperCase()}</span>
            )}
          </button>
        </div>
      </header>

      {/* Desktop Floating Cinema Topbar */}
      <header
        className={`sticky top-0 z-40 hidden w-full transition-all duration-300 lg:block ${
          scrolled
            ? 'border-b border-[var(--sc-border-subtle)] bg-[var(--sc-bg-glass)] shadow-lg backdrop-blur-xl'
            : 'border-b border-transparent bg-gradient-to-b from-[var(--sc-bg-canvas)]/90 to-transparent backdrop-blur-sm'
        }`}
      >
        <div className="mx-auto flex max-w-[1720px] items-center justify-between gap-3 px-4 py-3 xl:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={onGoHome}
            title="Voltar para o início"
            className="flex shrink-0 items-center gap-2.5 border-0 bg-transparent p-0 text-left cursor-pointer"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
              <SavanoLogo size={36} className="shadow-lg shadow-amber-950/25" />
              {theme === 'momolada' && (
                <svg
                  viewBox="0 0 24 14"
                  aria-hidden="true"
                  className="absolute -top-2 -right-2 h-4 w-5 drop-shadow"
                >
                  <path d="M12 7 L3 2 Q1 7 3 12 Z" fill="#ff4fa3" stroke="#fff" strokeWidth="1" />
                  <path d="M12 7 L21 2 Q23 7 21 12 Z" fill="#ff4fa3" stroke="#fff" strokeWidth="1" />
                  <circle cx="12" cy="7" r="2.6" fill="#ff85c0" stroke="#fff" strokeWidth="1" />
                </svg>
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 text-base font-bold tracking-tight text-[var(--sc-text-primary)]">
              Savano Cine
              {theme === 'momolada' && <Sparkles className="h-3.5 w-3.5 text-[var(--sc-accent-text)]" />}
            </span>
          </button>

          {/* Editorial Architectural Navigation */}
          <nav
            data-tour="nav-links"
            aria-label="Navegação principal"
            className="sc-no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto px-1 xl:gap-1.5"
          >
            {navItems.map(({ key, label, shortLabel, icon: Icon }) => {
              const active = !adminActive && activeKind === key
              const tourAttr =
                key === 'Online'
                  ? 'nav-online'
                  : key === 'Descobrir'
                    ? 'nav-surprise'
                    : undefined
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={label}
                  title={label}
                  data-tour={tourAttr}
                  onClick={() => onSelectKind(key)}
                  className={`relative flex shrink-0 items-center gap-1.5 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer xl:px-3 ${
                    active
                      ? 'bg-[var(--sc-accent-soft)]/70 text-[var(--sc-text-primary)]'
                      : 'text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)]/70 hover:text-[var(--sc-text-primary)]'
                  }`}
                >
                  <Icon className={`relative z-10 h-3.5 w-3.5 shrink-0 ${active ? 'text-[var(--sc-accent-text)]' : ''}`} />
                  <span className="relative z-10 whitespace-nowrap">{shortLabel}</span>
                  {active && (
                    <motion.span
                      layoutId="savano-nav-underline"
                      transition={SPRING_TACTILE}
                      className="absolute inset-x-2 bottom-0 h-0.5 bg-[var(--sc-accent)]"
                    />
                  )}
                </button>
              )
            })}

            {Boolean(activeProfile.isAdmin) && (
              <>
                <button
                  type="button"
                  title="Addons"
                  onClick={onOpenAddons}
                  className={`relative flex shrink-0 items-center gap-1.5 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer xl:px-3 ${
                    addonsActive
                      ? 'bg-[var(--sc-accent-soft)]/70 text-[var(--sc-text-primary)]'
                      : 'text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)]/70 hover:text-[var(--sc-text-primary)]'
                  }`}
                >
                  <Puzzle className={`relative z-10 h-3.5 w-3.5 shrink-0 ${addonsActive ? 'text-[var(--sc-accent-text)]' : ''}`} />
                  <span className="relative z-10 whitespace-nowrap">Addons</span>
                  {addonsActive && (
                    <motion.span
                      layoutId="savano-nav-underline"
                      transition={SPRING_TACTILE}
                      className="absolute inset-x-2 bottom-0 h-0.5 bg-[var(--sc-accent)]"
                    />
                  )}
                </button>

                <button
                  type="button"
                  title="Admin"
                  onClick={onOpenAdmin}
                  className={`relative flex shrink-0 items-center gap-1.5 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer xl:px-3 ${
                    adminActive && !addonsActive
                      ? 'bg-[var(--sc-accent-soft)]/70 text-[var(--sc-text-primary)]'
                      : 'text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)]/70 hover:text-[var(--sc-text-primary)]'
                  }`}
                >
                  <ShieldCheck className={`relative z-10 h-3.5 w-3.5 shrink-0 ${adminActive && !addonsActive ? 'text-[var(--sc-accent-text)]' : ''}`} />
                  <span className="relative z-10 whitespace-nowrap">Admin</span>
                  {adminBadgeCount > 0 && (
                    <span className="sc-tabular relative z-10 rounded-[var(--sc-radius-sm)] bg-[var(--sc-accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--sc-accent-ink)]">
                      {adminBadgeCount}
                    </span>
                  )}
                  {adminActive && !addonsActive && (
                    <motion.span
                      layoutId="savano-nav-underline"
                      transition={SPRING_TACTILE}
                      className="absolute inset-x-2 bottom-0 h-0.5 bg-[var(--sc-accent)]"
                    />
                  )}
                </button>
              </>
            )}
          </nav>

          {/* Right Action Cluster: Command Palette + Cabin Menu */}
          <div ref={cabinContainerRef} className="relative flex shrink-0 items-center gap-2">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Busca e comandos (Ctrl+K)"
                className="flex h-10 items-center gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 px-3 text-xs font-semibold text-[var(--sc-text-secondary)] transition hover:border-[var(--sc-accent)] hover:text-[var(--sc-text-primary)] cursor-pointer"
              >
                <span className="sr-only">Buscar e comandos</span>
                <Search className="h-3.5 w-3.5 text-[var(--sc-accent-text)]" />
                <span className="hidden 2xl:inline">Buscar</span>
                <kbd className="sc-mono rounded bg-[var(--sc-bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--sc-text-muted)]">
                  Ctrl+K
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={() => setCabinOpen((v) => !v)}
              aria-expanded={cabinOpen}
              aria-label="Menu de Cabine"
              className={`flex h-10 items-center gap-2 rounded-[var(--sc-radius-md)] border px-2 pr-2.5 text-left transition cursor-pointer ${
                cabinOpen
                  ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)]'
                  : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 hover:border-[var(--sc-border-strong)]'
              }`}
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[var(--sc-radius-sm)] text-xs font-bold text-white"
                style={{ background: activeStyle.background }}
              >
                {activeStyle.imageUrl && !brokenAvatarUrls.has(activeStyle.imageUrl) ? (
                  <img
                    src={activeStyle.imageUrl}
                    alt={activeProfile.name}
                    className="h-full w-full object-cover"
                    onError={() => markAvatarBroken(activeStyle.imageUrl!)}
                  />
                ) : (
                  activeStyle.badge
                )}
              </span>
              <span className="hidden max-w-24 truncate text-xs font-semibold text-[var(--sc-text-primary)] 2xl:inline">
                {activeProfile.name}
              </span>
              <span
                title={sourcesError ? 'API indisponível' : `${onlineCount}/${sources.length} fonte(s)`}
                className={`h-2 w-2 rounded-full ${
                  sourcesError ? 'bg-red-500' : onlineCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--sc-text-muted)] transition-transform ${
                  cabinOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {cabinOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={SPRING_CINEMATIC}
                  className="absolute top-12 right-0 z-50 w-80 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-3.5 shadow-[var(--sc-shadow-modal)] backdrop-blur-xl"
                >
                  {renderCabinPanelContent(false)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Backdrop + Physical Slide-in Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
            />

            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={SPRING_CINEMATIC}
              drag="x"
              dragConstraints={{ left: -280, right: 0 }}
              dragElastic={0.1}
              onDragEnd={(_, info) => {
                if (info.offset.x < -70 || info.velocity.x < -300) {
                  setMobileDrawerOpen(false)
                }
              }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col gap-4 overflow-y-auto border-r border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-4 shadow-2xl lg:hidden"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false)
                    onGoHome()
                  }}
                  className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left cursor-pointer"
                >
                  <SavanoLogo size={32} />
                  <span className="text-base font-bold tracking-tight text-[var(--sc-text-primary)]">
                    Savano Cine
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Fechar menu"
                  className="flex h-9 w-9 items-center justify-center rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-transparent text-[var(--sc-text-secondary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="flex flex-col gap-1">
                {navItems.map(({ key, label, icon: Icon }) => {
                  const active = !adminActive && activeKind === key
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false)
                        onSelectKind(key)
                      }}
                      className={`flex items-center gap-2.5 rounded-[var(--sc-radius-md)] border px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                        active
                          ? 'border-[var(--sc-accent)]/45 bg-[var(--sc-accent-soft)] text-[var(--sc-text-primary)]'
                          : 'border-transparent text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  )
                })}

                {Boolean(activeProfile.isAdmin) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false)
                        onOpenAddons()
                      }}
                      className={`flex items-center gap-2.5 rounded-[var(--sc-radius-md)] border px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                        addonsActive
                          ? 'border-[var(--sc-accent)]/45 bg-[var(--sc-accent-soft)] text-[var(--sc-text-primary)]'
                          : 'border-transparent text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)]'
                      }`}
                    >
                      <Puzzle className="h-4 w-4 shrink-0" />
                      <span>Addons</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false)
                        onOpenAdmin()
                      }}
                      className={`flex items-center justify-between gap-2 rounded-[var(--sc-radius-md)] border px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                        adminActive && !addonsActive
                          ? 'border-[var(--sc-accent)]/45 bg-[var(--sc-accent-soft)] text-[var(--sc-text-primary)]'
                          : 'border-transparent text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Admin</span>
                      </span>
                      {adminBadgeCount > 0 && (
                        <span className="sc-tabular rounded-full bg-[var(--sc-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--sc-accent-text)]">
                          {adminBadgeCount}
                        </span>
                      )}
                    </button>
                  </>
                )}
              </nav>

              <div className="border-t border-[var(--sc-border-subtle)] pt-3">
                {renderCabinPanelContent(true)}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
