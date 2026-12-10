import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  Film,
  FolderPlus,
  Gamepad2,
  Globe,
  HardDrive,
  HelpCircle,
  Home,
  Lock,
  Menu,
  Palette,
  Pencil,
  PlayCircle,
  Plus,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tv,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { MediaSource, Profile } from '../../domain/catalog'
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
}

/** Persistent navigation rail with responsive brand collapse, profiles, and catalog tools. */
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
  onGoHome,
  onOpenAdmin,
  onOpenAddons,
  onStartTour,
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
}: SidebarProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [addingSource, setAddingSource] = useState(false)
  const [sourceName, setSourceName] = useState('')
  const [sourcePath, setSourcePath] = useState('')
  const [sourceStatus, setSourceStatus] = useState('')
  const [savingSource, setSavingSource] = useState(false)
  const [brokenAvatarUrls, setBrokenAvatarUrls] = useState<Set<string>>(() => new Set())
  const [tvMode, setTvMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    const active = localStorage.getItem('savano-cine-tv-mode') === '1'
    if (active) document.documentElement.setAttribute('data-tv', 'true')
    return active
  })
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [desktopCollapsed, setDesktopCollapsed] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  }, [])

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

  return (
    <>
      {/* Mobile / Tablet Compact Topbar with Hamburger */}
      <div className="flex w-full items-center justify-between gap-3 border-b border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Abrir menu"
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
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label={`Perfil ativo: ${activeProfile.name}`}
          className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)]"
          style={{ background: activeStyle.background }}
        >
          {activeStyle.imageUrl && !brokenAvatarUrls.has(activeStyle.imageUrl) ? (
            <img src={activeStyle.imageUrl} alt={activeProfile.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs font-bold text-white">{activeProfile.name.slice(0, 1).toUpperCase()}</span>
          )}
        </button>
      </div>

      {/* Desktop Reopen Slim Rail when Sidebar is collapsed (hover or click to expand, never overlaps search) */}
      {desktopCollapsed && (
        <div
          onMouseEnter={() => setDesktopCollapsed(false)}
          className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-14 lg:shrink-0 lg:flex-col lg:items-center lg:gap-4 lg:border-r lg:border-[var(--sc-border-subtle)] lg:bg-[var(--sc-bg-elevated)] lg:py-5"
        >
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            aria-label="Abrir menu lateral"
            title="Abrir menu lateral"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] hover:border-[var(--sc-accent)] cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onGoHome}
            title="Voltar para o início"
            className="border-0 bg-transparent p-0 cursor-pointer"
          >
            <SavanoLogo size={32} />
          </button>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileDrawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col gap-3.5 overflow-y-auto border-r border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-3.5 transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:translate-x-0 lg:p-4 ${
          mobileDrawerOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        } ${desktopCollapsed ? 'lg:hidden' : 'lg:flex'}`}
      >
        {/* Clickable Brand + Collapse/Close Toggle */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false)
              onGoHome()
            }}
            title="Voltar para o início"
            className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left cursor-pointer"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
              <SavanoLogo size={36} className="shadow-lg shadow-amber-950/30" />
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
              {theme === 'momolada' && <Sparkles className="h-3.5 w-3.5 text-[var(--sc-accent)]" />}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false)
              setDesktopCollapsed(true)
            }}
            aria-label="Recolher menu"
            title="Recolher menu"
            className="flex h-8 w-8 items-center justify-center rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-transparent text-[var(--sc-text-secondary)] hover:bg-white/10 hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4 lg:hidden" />
            <Menu className="hidden h-4 w-4 lg:block" />
          </button>
        </div>

      {/* Active Profile Switcher */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((value) => !value)}
          className="flex w-full items-center gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-2.5 text-left transition hover:border-white/25 cursor-pointer"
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
                        {profile.hasPassword && <Lock className="h-3 w-3 shrink-0 text-[var(--sc-accent)]" />}
                      </span>
                      <span className="sc-tabular block text-[10px] text-[var(--sc-text-muted)]">
                        {profile.watchedCount ?? 0} assistido(s)
                      </span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sc-accent)]" />}
                  </button>
                  {(profile.id === activeProfile.id || (!profile.hasPassword && !profile.isAdmin)) && (
                    <button
                      type="button"
                      title={`Editar ${profile.name}`}
                      onClick={() => {
                        onOpenProfileEditor(profile)
                        setProfileMenuOpen(false)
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
              }}
              className="mt-1 flex items-center gap-2 rounded-[var(--sc-radius-sm)] border border-dashed border-[var(--sc-border-subtle)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:text-[var(--sc-text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar perfil
            </button>
          </div>
        )}
      </div>

      {/* Primary Streaming Nav */}
      <nav data-tour="nav-links" className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
        {[
          { key: 'Todos' as const, label: 'Início', icon: Home },
          { key: 'Continuar' as const, label: 'Continuar assistindo', icon: PlayCircle },
          { key: 'Local' as const, label: 'Acervo Local', icon: HardDrive },
          { key: 'Online' as const, label: 'Acervo Online', icon: Globe },
          { key: 'Descobrir' as const, label: 'Me Surpreenda', icon: Sparkles },
          { key: 'Social' as const, label: 'Comunidade', icon: Users },
          { key: 'Calendário' as const, label: 'Calendário', icon: Calendar },
          { key: 'Filme' as const, label: 'Filmes', icon: Film },
          { key: 'Série' as const, label: 'Séries', icon: Tv },
        ].map(({ key, label, icon: Icon }) => {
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
              data-tour={tourAttr}
              onClick={() => {
                setMobileDrawerOpen(false)
                onSelectKind(key)
              }}
              className={`flex shrink-0 items-center gap-2.5 rounded-[var(--sc-radius-md)] border px-3 py-2 text-sm font-medium transition cursor-pointer ${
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
              onClick={onOpenAddons}
              className={`flex shrink-0 items-center gap-2.5 rounded-[var(--sc-radius-md)] border px-3 py-2 text-sm font-medium transition cursor-pointer ${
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
              onClick={onOpenAdmin}
              className={`flex shrink-0 items-center justify-between gap-2 rounded-[var(--sc-radius-md)] border px-3 py-2 text-sm font-medium transition cursor-pointer ${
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
                <span className="sc-tabular rounded-full bg-[var(--sc-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--sc-accent)]">
                  {adminBadgeCount}
                </span>
              )}
            </button>
          </>
        )}
      </nav>

      {/* Compact Sources & Refresh */}
      <div className="mt-auto hidden flex-col gap-2.5 border-t border-[var(--sc-border-subtle)] pt-3 lg:flex">
        <div
          data-tour="profile-theme"
          className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-2.5 py-2"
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
                className={`rounded-[var(--sc-radius-sm)] px-1.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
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
            className={`mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
              tvMode
                ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                : 'border-transparent bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
            }`}
          >
            <Tv className="h-3.5 w-3.5" />
            <span>{tvMode ? 'Modo Smart TV: Ativo' : 'Ativar Modo Smart TV'}</span>
          </button>
          {onOpenPreferences && (
            <button
              type="button"
              onClick={onOpenPreferences}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border border-transparent bg-[var(--sc-bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--sc-text-secondary)] transition hover:text-[var(--sc-text-primary)] cursor-pointer"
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
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--sc-accent)] transition hover:opacity-90 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Instalar App</span>
            </button>
          )}
        </div>

        {gamepadConnected && (
          <div className="flex items-center gap-2 rounded-[var(--sc-radius-md)] border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200">
            <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
            <span>Controle conectado</span>
          </div>
        )}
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
          <button
            type="button"
            onClick={() => setAddingSource((value) => !value)}
            title="Adicionar fonte"
            className="flex items-center gap-1 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Fonte
          </button>
          {onStartTour && (
            <button
              type="button"
              onClick={onStartTour}
              title="Rever tutorial passo a passo"
              className="flex items-center gap-1 rounded-[var(--sc-radius-sm)] px-2 py-1.5 text-xs text-[var(--sc-text-secondary)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-accent)] cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Tutorial
            </button>
          )}
        </div>

        {addingSource && (
          <form className="flex flex-col gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-2.5" onSubmit={submitSource}>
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
    </aside>
    </>
  )
}
