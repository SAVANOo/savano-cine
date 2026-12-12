import { Command } from 'cmdk'
import {
  Calendar,
  Globe,
  HardDrive,
  HelpCircle,
  Home,
  Palette,
  Play,
  PlayCircle,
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
import { useEffect } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_CINEMATIC } from '../../domain/motionPresets'
import { translateGenre } from '../../domain/uiHelpers'

type NavKind = 'Todos' | 'Local' | 'Online' | 'Filme' | 'Série' | 'Continuar' | 'Descobrir' | 'Social' | 'Calendário'

type CommandPaletteProps = {
  open: boolean
  onClose: () => void
  catalog: LibraryItem[]
  isAdmin: boolean
  theme: 'dark' | 'light' | 'momolada'
  onSelectKind: (kind: NavKind) => void
  onOpenDetails: (item: LibraryItem) => void
  onPlayItem: (item: LibraryItem) => void
  onOpenAdmin: () => void
  onOpenPreferences: () => void
  onToggleTheme: () => void
  onToggleTvMode: () => void
  onRefreshCatalog: () => void
  onStartTour: () => void
}

/** Global Ctrl+K / Cmd+K cinema command palette powered by cmdk + Motion. */
export function CommandPalette({
  open,
  onClose,
  catalog,
  isAdmin,
  theme,
  onSelectKind,
  onOpenDetails,
  onPlayItem,
  onOpenAdmin,
  onOpenPreferences,
  onToggleTheme,
  onToggleTvMode,
  onRefreshCatalog,
  onStartTour,
}: CommandPaletteProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose()
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Paleta de comandos"
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={SPRING_CINEMATIC}
            className="w-full max-w-2xl overflow-hidden rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] text-[var(--sc-text-primary)] shadow-[var(--sc-shadow-modal)]"
          >
            <Command label="Paleta de comandos Savano Cine" className="flex flex-col">
              <div className="flex items-center gap-3 border-b border-[var(--sc-border-subtle)] px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-[var(--sc-accent-text)]" />
                <Command.Input
                  autoFocus
                  placeholder="Buscar filmes, séries ou comandos..."
                  className="w-full border-0 bg-transparent text-sm text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar paleta"
                  className="flex h-7 w-7 items-center justify-center rounded-[var(--sc-radius-sm)] text-[var(--sc-text-muted)] hover:bg-[var(--sc-bg-surface)] hover:text-[var(--sc-text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <Command.List className="max-h-[58vh] overflow-y-auto p-2">
                <Command.Empty className="py-8 text-center text-xs text-[var(--sc-text-muted)]">
                  Nenhum título ou comando encontrado.
                </Command.Empty>

                <Command.Group
                  heading="Navegação Rápida"
                  className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-[var(--sc-text-muted)]"
                >
                  {[
                    { label: 'Início', icon: Home, action: () => onSelectKind('Todos') },
                    { label: 'Me Surpreenda (Estúdio 3D)', icon: Sparkles, action: () => onSelectKind('Descobrir') },
                    { label: 'Continuar assistindo', icon: PlayCircle, action: () => onSelectKind('Continuar') },
                    { label: 'Acervo Online (Addons)', icon: Globe, action: () => onSelectKind('Online') },
                    { label: 'Acervo Local', icon: HardDrive, action: () => onSelectKind('Local') },
                    { label: 'Comunidade', icon: Users, action: () => onSelectKind('Social') },
                    { label: 'Calendário de Séries', icon: Calendar, action: () => onSelectKind('Calendário') },
                    ...(isAdmin ? [{ label: 'Painel Admin', icon: ShieldCheck, action: onOpenAdmin }] : []),
                  ].map(({ label, icon: Icon, action }) => (
                    <Command.Item
                      key={label}
                      value={label}
                      onSelect={() => {
                        onClose()
                        action()
                      }}
                      className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </Command.Item>
                  ))}
                </Command.Group>

                {catalog.length > 0 && (
                  <Command.Group
                    heading="Catálogo Local"
                    className="mt-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-[var(--sc-text-muted)]"
                  >
                    {catalog.slice(0, 60).map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.title} ${(item.genres ?? []).map(translateGenre).join(' ')} ${item.year ?? ''}`}
                        onSelect={() => {
                          onClose()
                          onOpenDetails(item)
                        }}
                        className="flex items-center justify-between gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-bg-surface)] cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Play className="h-3.5 w-3.5 shrink-0 text-[var(--sc-accent-text)]" />
                          <span className="truncate font-semibold">{item.title}</span>
                          {item.year && <span className="sc-tabular text-[11px] text-[var(--sc-text-muted)]">{item.year}</span>}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onClose()
                            onPlayItem(item)
                          }}
                          className="shrink-0 rounded-full bg-[var(--sc-accent)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--sc-accent-ink)] cursor-pointer"
                        >
                          Assistir
                        </button>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                <Command.Group
                  heading="Ações da Cabine"
                  className="mt-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-[var(--sc-text-muted)]"
                >
                  <Command.Item
                    value={`Alternar tema ${theme === 'dark' ? 'claro' : 'escuro'}`}
                    onSelect={() => {
                      onClose()
                      onToggleTheme()
                    }}
                    className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                  >
                    <Palette className="h-4 w-4 shrink-0" />
                    <span>Alternar tema ({theme === 'dark' ? 'ir para Claro' : 'ir para Escuro'})</span>
                  </Command.Item>
                  <Command.Item
                    value="Alternar Modo Smart TV"
                    onSelect={() => {
                      onClose()
                      onToggleTvMode()
                    }}
                    className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                  >
                    <Tv className="h-4 w-4 shrink-0" />
                    <span>Alternar Modo Smart TV</span>
                  </Command.Item>
                  <Command.Item
                    value="Preferências do perfil"
                    onSelect={() => {
                      onClose()
                      onOpenPreferences()
                    }}
                    className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    <span>Preferências do perfil</span>
                  </Command.Item>
                  <Command.Item
                    value="Atualizar catálogo"
                    onSelect={() => {
                      onClose()
                      onRefreshCatalog()
                    }}
                    className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0" />
                    <span>Atualizar catálogo</span>
                  </Command.Item>
                  <Command.Item
                    value="Rever tutorial"
                    onSelect={() => {
                      onClose()
                      onStartTour()
                    }}
                    className="flex items-center gap-3 rounded-[var(--sc-radius-md)] px-3 py-2 text-xs font-semibold text-[var(--sc-text-primary)] aria-selected:bg-[var(--sc-accent-soft)] aria-selected:text-[var(--sc-accent-text)] cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4 shrink-0" />
                    <span>Rever tutorial passo a passo</span>
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
