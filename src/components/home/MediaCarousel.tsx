import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { MediaCard } from '../media/MediaCard'

type MediaCarouselProps = {
  title: string
  subtitle?: string
  items: LibraryItem[]
  variant?: 'poster' | 'landscape'
  onPlay: (item: LibraryItem) => void
  onOpenDetails: (item: LibraryItem) => void
  onToggleWatchlist?: (item: LibraryItem) => void
  onRemoveFromContinue?: (item: LibraryItem) => void
}

/** Horizontal streaming carousel row powered by Embla inertial physics and spotlight dimming. */
export function MediaCarousel({
  title,
  subtitle,
  items,
  variant = 'poster',
  onPlay,
  onOpenDetails,
  onToggleWatchlist,
  onRemoveFromContinue,
}: MediaCarouselProps) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    dragFree: true,
    containScroll: 'trimSnaps',
  })
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)
  const [hoveredId, setHoveredId] = useState<string | null>(null)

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
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 text-lg font-bold tracking-tight text-[var(--sc-text-primary)] sm:text-xl">{title}</h2>
          {subtitle && <span className="text-xs text-[var(--sc-text-muted)]">{subtitle}</span>}
        </div>
        <span className="sc-tabular text-xs font-medium text-[var(--sc-text-muted)]">{items.length} títulos</span>
      </div>

      <div className="relative">
        {canPrev && (
          <button
            type="button"
            aria-label={`Rolar ${title} para a esquerda`}
            onClick={() => emblaApi?.scrollPrev()}
            className="absolute top-1/2 left-1 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[var(--sc-radius-md)] border border-white/15 bg-black/80 text-white opacity-0 backdrop-blur-md transition group-hover/row:opacity-100 hover:border-[var(--sc-accent)] hover:bg-black sm:flex cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div ref={emblaRef} className="overflow-hidden py-1">
          <div className="flex gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className={
                  variant === 'landscape'
                    ? 'w-[var(--sc-card-w-landscape)] shrink-0'
                    : 'w-[var(--sc-card-w-poster)] shrink-0'
                }
              >
                <MediaCard
                  item={item}
                  variant={variant}
                  dimmed={hoveredId !== null && hoveredId !== item.id}
                  onHoverChange={(isHovered) => setHoveredId(isHovered ? item.id : null)}
                  onPlay={onPlay}
                  onOpenDetails={onOpenDetails}
                  onToggleWatchlist={onToggleWatchlist}
                  onRemoveFromContinue={onRemoveFromContinue}
                />
              </div>
            ))}
          </div>
        </div>

        {canNext && (
          <button
            type="button"
            aria-label={`Rolar ${title} para a direita`}
            onClick={() => emblaApi?.scrollNext()}
            className="absolute top-1/2 right-1 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[var(--sc-radius-md)] border border-white/15 bg-black/80 text-white opacity-0 backdrop-blur-md transition group-hover/row:opacity-100 hover:border-[var(--sc-accent)] hover:bg-black sm:flex cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>
    </section>
  )
}
