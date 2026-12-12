import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, HardDrive, Play, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { AddonMetaSummary } from '../../domain/addonTypes'
import { proxiedArtwork } from '../../domain/artworkProxy'
import type { LibraryItem } from '../../domain/catalog'

export type UnifiedCarouselItem = {
  key: string
  source: 'local' | 'online'
  title: string
  subtitle: string
  kindLabel: string
  poster: string | null
  progressPct?: number
  isLocalAvailable?: boolean
  localItem?: LibraryItem
  onlineItem?: AddonMetaSummary
  playableUrl?: string
  startPosition?: number
}

type UnifiedCarouselRowProps = {
  title: string
  subtitle?: string
  items: UnifiedCarouselItem[]
  onSelect: (item: UnifiedCarouselItem) => void
  onRemove?: (item: UnifiedCarouselItem) => void
  actionLabel?: string
  onAction?: () => void
}

/** Unified horizontal Embla carousel mixing Local and Online items with local-availability badges. */
export function UnifiedCarouselRow({
  title,
  subtitle,
  items,
  onSelect,
  onRemove,
  actionLabel,
  onAction,
}: UnifiedCarouselRowProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    dragFree: true,
    containScroll: 'trimSnaps',
  })
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)
  const [brokenPosters, setBrokenPosters] = useState<Set<string>>(() => new Set())

  const syncScrollState = useCallback(() => {
    if (!emblaApi) return
    setCanPrev(emblaApi.canScrollPrev())
    setCanNext(emblaApi.canScrollNext())
  }, [emblaApi])

  useEffect(() => {
    if (!emblaApi) return
    const raf = requestAnimationFrame(syncScrollState)
    emblaApi.on('select', syncScrollState)
    emblaApi.on('reInit', syncScrollState)
    return () => {
      cancelAnimationFrame(raf)
      emblaApi.off('select', syncScrollState)
      emblaApi.off('reInit', syncScrollState)
    }
  }, [emblaApi, syncScrollState, items.length])

  if (items.length === 0) return null

  return (
    <section className="group/row relative flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="m-0 text-lg font-bold tracking-tight text-[var(--sc-text-primary)] sm:text-xl">{title}</h2>
          {subtitle && <span className="text-xs text-[var(--sc-text-muted)]">{subtitle}</span>}
        </div>
        {actionLabel && onAction ? (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-semibold text-[var(--sc-accent-text)] hover:underline cursor-pointer"
          >
            {actionLabel}
          </button>
        ) : (
          <span className="sc-tabular text-xs font-medium text-[var(--sc-text-muted)]">{items.length} títulos</span>
        )}
      </div>

      <div className="relative">
        {canPrev && (
          <button
            type="button"
            onClick={() => emblaApi?.scrollPrev()}
            aria-label={`Rolar ${title} para a esquerda`}
            className="absolute top-1/2 left-1 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[var(--sc-radius-md)] border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition group-hover/row:opacity-100 hover:border-[var(--sc-accent)] hover:bg-black sm:flex cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div ref={emblaRef} className="overflow-hidden py-1">
          <div className="flex gap-3.5">
            {items.map((item) => {
              const showPoster = Boolean(item.poster) && !brokenPosters.has(item.poster!)
              return (
                <div
                  key={item.key}
                  className="group relative w-[160px] shrink-0 overflow-hidden rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-left transition hover:-translate-y-0.5 hover:border-[var(--sc-accent)]/60 sm:w-[182px]"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="w-full text-left cursor-pointer"
                  >
                    <div className="relative aspect-[2/3] w-full bg-gradient-to-br from-neutral-900 via-neutral-950 to-black">
                      {showPoster ? (
                        <img
                          src={proxiedArtwork(item.poster)!}
                          alt={item.title}
                          loading="lazy"
                          onError={() => setBrokenPosters((prev) => new Set(prev).add(item.poster!))}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                          <span className="line-clamp-3 text-xs font-bold text-white/95">{item.title}</span>
                        </div>
                      )}

                      <span className="absolute top-2 left-2 rounded-[var(--sc-radius-sm)] bg-black/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                        {item.kindLabel}
                      </span>

                      {item.isLocalAvailable && (
                        <span
                          title="Disponível localmente no acervo"
                          className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-[var(--sc-radius-sm)] bg-black/80 text-emerald-400"
                        >
                          <HardDrive className="h-3 w-3" />
                        </span>
                      )}

                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/40">
                        <span className="flex h-11 w-11 scale-90 items-center justify-center rounded-[var(--sc-radius-md)] bg-white/95 text-neutral-950 opacity-0 shadow-xl transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </span>
                      </div>

                      {typeof item.progressPct === 'number' && item.progressPct > 0 && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/20">
                          <div className="h-full bg-[var(--sc-accent)]" style={{ width: `${item.progressPct}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="m-0 truncate text-xs font-semibold text-[var(--sc-text-primary)]">{item.title}</p>
                      <p className="m-0 mt-0.5 truncate text-[11px] text-[var(--sc-text-muted)]">{item.subtitle}</p>
                    </div>
                  </button>

                  {onRemove && (
                    <button
                      type="button"
                      aria-label={`Remover ${item.title} de ${title}`}
                      title="Remover"
                      onClick={(e) => {
                        e.stopPropagation()
                        onRemove(item)
                      }}
                      className="absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-[var(--sc-radius-sm)] bg-black/85 text-white/90 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-red-600 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {canNext && (
          <button
            type="button"
            onClick={() => emblaApi?.scrollNext()}
            aria-label={`Rolar ${title} para a direita`}
            className="absolute top-1/2 right-1 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[var(--sc-radius-md)] border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition group-hover/row:opacity-100 hover:border-[var(--sc-accent)] hover:bg-black sm:flex cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>
    </section>
  )
}
