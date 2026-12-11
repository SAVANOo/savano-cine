import { Check, Info, Play, Plus, Star, X } from 'lucide-react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_TACTILE } from '../../domain/motionPresets'
import { resolvePlayableMedia, translateGenre } from '../../domain/uiHelpers'
import { Badge } from '../ui/Badge'

type MediaCardProps = {
  item: LibraryItem
  variant?: 'poster' | 'landscape'
  dimmed?: boolean
  onHoverChange?: (hovered: boolean) => void
  onPlay: (item: LibraryItem) => void
  onOpenDetails: (item: LibraryItem) => void
  onToggleWatchlist?: (item: LibraryItem) => void
  onRemoveFromContinue?: (item: LibraryItem) => void
}

/**
 * Streaming media card with subtle 3D specular tilt and spring lift:
 * - Clicking the cover/play area starts playback directly.
 * - Clicking the info button (or title/meta footer) opens the detail view.
 */
export function MediaCard({
  item,
  variant = 'poster',
  dimmed = false,
  onHoverChange,
  onPlay,
  onOpenDetails,
  onToggleWatchlist,
  onRemoveFromContinue,
}: MediaCardProps) {
  const playable = Boolean(resolvePlayableMedia(item))
  const hasSubtitles =
    Boolean(item.subtitleUrl) ||
    Boolean(item.subtitles?.some((sub) => sub.available)) ||
    Boolean(item.seasons?.some((s) => s.episodes.some((ep) => ep.subtitles.some((sub) => sub.available))))
  const imageUrl =
    variant === 'landscape'
      ? item.artwork.bannerUrl || item.artwork.posterUrl
      : item.artwork.posterUrl || item.artwork.bannerUrl
  const stars = item.rating?.score ? Math.max(1, Math.min(5, Math.round(item.rating.score / 2))) : 0
  const progress = Math.max(0, Math.min(100, item.progress ?? 0))
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [glarePos, setGlarePos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 50,
    y: 50,
    visible: false,
  })

  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), SPRING_TACTILE)
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-5, 5]), SPRING_TACTILE)

  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [contextMenu])

  function handleCoverClick() {
    if (playable) {
      onPlay(item)
    } else {
      onOpenDetails(item)
    }
  }

  const isCoarsePointer =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

  return (
    <motion.article
      style={
        isCoarsePointer
          ? undefined
          : { rotateX, rotateY, transformPerspective: 900 }
      }
      animate={{ opacity: dimmed ? 0.72 : 1 }}
      whileHover={isCoarsePointer ? undefined : { y: -4 }}
      transition={SPRING_TACTILE}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseMove={(e) => {
        if (isCoarsePointer) return
        const rect = e.currentTarget.getBoundingClientRect()
        const nx = (e.clientX - rect.left) / rect.width - 0.5
        const ny = (e.clientY - rect.top) / rect.height - 0.5
        mx.set(nx)
        my.set(ny)
        setGlarePos({
          x: Math.round((nx + 0.5) * 100),
          y: Math.round((ny + 0.5) * 100),
          visible: true,
        })
      }}
      onMouseLeave={() => {
        onHoverChange?.(false)
        mx.set(0)
        my.set(0)
        setGlarePos((prev) => ({ ...prev, visible: false }))
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        setContextMenu({
          x: Math.min(event.clientX, window.innerWidth - 200),
          y: Math.min(event.clientY, window.innerHeight - 170),
        })
      }}
      className="group relative flex h-full w-full flex-col overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] transition-colors duration-200 hover:border-[var(--sc-border-strong)] hover:shadow-[var(--sc-shadow-card)]"
    >
      {/* Cover / Direct Play Zone */}
      <button
        type="button"
        onClick={handleCoverClick}
        aria-label={playable ? `Assistir ${item.title}` : `Abrir detalhes de ${item.title}`}
        className={`sc-clickable-card relative w-full overflow-hidden border-0 bg-[var(--sc-bg-elevated)] p-0 text-left ${
          variant === 'landscape' ? 'aspect-video' : 'aspect-[2/3]'
        }`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={item.title}
            loading="lazy"
            className="h-full w-full animate-none bg-[var(--sc-bg-surface-hover)] object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1b1f2a] via-[#12141a] to-[#090a0d] p-4 text-center">
            <span className="line-clamp-3 text-sm font-bold text-white/95">{item.title}</span>
            {item.year && <span className="sc-tabular mt-1 text-xs text-white/65">{item.year}</span>}
          </div>
        )}

        {/* Specular Light Reflection */}
        {glarePos.visible && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              background: `radial-gradient(220px circle at ${glarePos.x}% ${glarePos.y}%, rgba(255,255,255,0.16), transparent 68%)`,
            }}
          />
        )}

        {/* Top badges */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <Badge tone="dark">{item.kind}</Badge>
          </div>
          <div className="flex items-center gap-1">
            {hasSubtitles && <Badge tone="dark">CC</Badge>}
            {onRemoveFromContinue && (
              <span
                role="button"
                tabIndex={0}
                aria-label={`Remover ${item.title} de Continue assistindo`}
                title="Remover de Continue assistindo"
                onClick={(e) => {
                  e.stopPropagation()
                  onRemoveFromContinue(item)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.stopPropagation()
                    onRemoveFromContinue(item)
                  }
                }}
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-black/80 text-white/90 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-red-600 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>

        {/* Center Play Hover Overlay */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/45">
          <span className="flex h-12 w-12 scale-90 items-center justify-center rounded-full bg-white/95 text-neutral-950 opacity-0 shadow-xl transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {/* Progress Bar */}
        {progress > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div className="h-full bg-[var(--sc-accent)]" style={{ width: `${progress}%` }} />
          </div>
        )}
      </button>

      {/* Card Footer: Title + Info Button */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenDetails(item)}
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left cursor-pointer"
            title={`Mais informações sobre ${item.title}`}
          >
            <h3 className="m-0 min-h-[2.5rem] line-clamp-2 text-sm font-semibold leading-snug text-[var(--sc-text-primary)] transition-colors">
              {item.title}
            </h3>
            <p className="sc-tabular mt-1 mb-0 truncate text-xs text-[var(--sc-text-secondary)]">
              {item.year ? `${item.year} · ` : ''}
              {item.meta}
            </p>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {onToggleWatchlist && (
              <button
                type="button"
                onClick={() => onToggleWatchlist(item)}
                aria-label={item.inWatchlist ? `Remover ${item.title} da minha lista` : `Adicionar ${item.title} à minha lista`}
                title={item.inWatchlist ? 'Na minha lista' : 'Adicionar à minha lista'}
                className={`flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full border transition cursor-pointer ${
                  item.inWatchlist
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] hover:border-[var(--sc-border-strong)] hover:bg-[var(--sc-bg-surface-hover)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                {item.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              aria-label={`Mais informações sobre ${item.title}`}
              title="Mais informações"
              className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] text-[var(--sc-text-secondary)] transition hover:border-[var(--sc-border-strong)] hover:bg-[var(--sc-bg-surface-hover)] hover:text-[var(--sc-text-primary)] cursor-pointer"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sc-text-muted)]">
          <span className="truncate">
            {(item.genres ?? []).slice(0, 2).map(translateGenre).join(' · ') || item.detail}
          </span>
          {stars > 0 && (
            <span className="sc-tabular inline-flex shrink-0 items-center gap-0.5 font-semibold text-[var(--sc-accent)]">
              <Star className="h-3 w-3 fill-current" />
              {stars}
            </span>
          )}
        </div>
      </div>

      <AnimatePresence>
        {contextMenu && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={SPRING_TACTILE}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-48 space-y-1 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-1.5 text-xs text-[var(--sc-text-primary)] shadow-[var(--sc-shadow-modal)]"
          >
            {playable && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null)
                  onPlay(item)
                }}
                className="flex w-full items-center gap-2 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-left hover:bg-[var(--sc-bg-surface)] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 text-[var(--sc-accent)]" />
                Assistir agora
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null)
                onOpenDetails(item)
              }}
              className="flex w-full items-center gap-2 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-left hover:bg-[var(--sc-bg-surface)] cursor-pointer"
            >
              <Info className="h-3.5 w-3.5" />
              Mais informações
            </button>
            {onToggleWatchlist && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null)
                  onToggleWatchlist(item)
                }}
                className="flex w-full items-center gap-2 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-left hover:bg-[var(--sc-bg-surface)] cursor-pointer"
              >
                {item.inWatchlist ? <Check className="h-3.5 w-3.5 text-[var(--sc-accent)]" /> : <Plus className="h-3.5 w-3.5" />}
                {item.inWatchlist ? 'Remover da lista' : 'Minha lista'}
              </button>
            )}
            {onRemoveFromContinue && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null)
                  onRemoveFromContinue(item)
                }}
                className="flex w-full items-center gap-2 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-left text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Remover de Continue
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}
