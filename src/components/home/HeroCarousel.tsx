import { Check, ChevronLeft, ChevronRight, Info, Play, Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useAmbientColor } from '../../domain/ambientColor'
import type { LibraryItem } from '../../domain/catalog'
import { EASE_CINEMA, SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { resolvePlayableMedia, translateGenre } from '../../domain/uiHelpers'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

type HeroCarouselProps = {
  items: LibraryItem[]
  onPlay: (item: LibraryItem) => void
  onOpenDetails: (item: LibraryItem) => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

const SLIDE_DURATION_MS = 8000

/** Rotating cinema hero spotlight with Ambilight backdrop extraction, Ken Burns motion, and live slide progress. */
export function HeroCarousel({ items, onPlay, onOpenDetails, onToggleWatchlist }: HeroCarouselProps) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const slides = items.slice(0, 6)
  const safeIndex = slides.length > 0 ? index % slides.length : 0
  const active = slides[safeIndex]

  const backdrop = active ? active.artwork.bannerUrl || active.artwork.posterUrl : null
  const ambientColor = useAmbientColor(backdrop)

  useEffect(() => {
    if (slides.length <= 1 || paused) return
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % slides.length)
    }, SLIDE_DURATION_MS)
    return () => window.clearInterval(timer)
  }, [slides.length, paused])

  if (!active) return null

  const hasRealBanner = Boolean(active.artwork.bannerUrl)
  const playable = Boolean(resolvePlayableMedia(active))
  const hasProgress = Boolean(active.resume) || (active.progress ?? 0) > 0
  const missingSource = (active.tags ?? []).includes('sem-fonte')

  return (
    <div className="relative">
      {/* Dynamic Ambilight Halo behind Hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -bottom-10 top-6 -z-10 rounded-[var(--sc-radius-xl)] opacity-45 blur-3xl transition-colors duration-1000"
        style={{
          background: `radial-gradient(ellipse at 50% 60%, ${ambientColor}, transparent 72%)`,
        }}
      />

      <section
        data-dark-surface="true"
        className="relative overflow-hidden rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[#090a0d] shadow-[var(--sc-shadow-card)]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Backdrop Image + Ken Burns + Cinematic Gradient */}
        <div className="relative min-h-[360px] sm:min-h-[430px] lg:min-h-[480px]">
          <AnimatePresence mode="sync">
            <motion.div
              key={active.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.7, ease: EASE_CINEMA }}
              className="absolute inset-0"
            >
              {backdrop ? (
                <img
                  src={backdrop}
                  alt={active.title}
                  className={`h-full w-full object-cover object-center ${
                    hasRealBanner ? 'sc-ken-burns' : 'scale-110 opacity-35 blur-2xl'
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-amber-950/45 via-neutral-900 to-black" />
              )}
            </motion.div>
          </AnimatePresence>

          <div className="absolute inset-0 bg-gradient-to-r from-[#08090d] via-[#08090d]/82 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-transparent to-black/30" />

          {/* Staggered Foreground Content */}
          <div className="relative z-10 flex min-h-[360px] items-end justify-between gap-8 p-6 sm:min-h-[430px] sm:p-10 lg:min-h-[480px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING_CINEMATIC}
                className="flex max-w-2xl flex-col justify-end"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{active.kind}</Badge>
                  {active.year && <Badge tone="dark" className="sc-tabular">{active.year}</Badge>}
                  {(active.genres ?? []).slice(0, 2).map((genre) => (
                    <Badge key={genre} tone="dark">
                      {translateGenre(genre)}
                    </Badge>
                  ))}
                  {missingSource && (
                    <Badge tone="gold" className="border-amber-400/60 bg-amber-400/90 text-black">
                      Sem fonte
                    </Badge>
                  )}
                </div>

                <h1 className="m-0 text-2xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                  {active.title}
                </h1>

                <p className="sc-tabular mt-2 mb-0 text-xs font-medium text-white/75 sm:text-sm">
                  {active.meta}
                  {active.resume?.season && active.resume?.episode
                    ? ` · Continuar T${active.resume.season}:E${active.resume.episode}`
                    : ''}
                </p>

                <p className="mt-3 mb-0 line-clamp-3 max-w-xl text-sm leading-relaxed text-white/80">
                  {active.overview || (missingSource
                    ? 'Catálogo dos seus addons online. Instale uma fonte de vídeo para assistir.'
                    : 'Pronto para assistir diretamente do seu catálogo local.')}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {playable && (
                    <Button variant="light" size="lg" onClick={() => onPlay(active)}>
                      <Play className="h-4 w-4 fill-current" />
                      {hasProgress ? 'Retome' : 'Assistir'}
                    </Button>
                  )}
                  <Button variant="secondary" size="lg" onClick={() => onOpenDetails(active)}>
                    <Info className="h-4 w-4" />
                    Mais informações
                  </Button>
                  {onToggleWatchlist && (
                    <Button
                      variant="secondary"
                      size="lg"
                      aria-pressed={Boolean(active.inWatchlist)}
                      onClick={() => onToggleWatchlist(active)}
                    >
                      {active.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      {active.inWatchlist ? 'Na minha lista' : 'Minha lista'}
                    </Button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>

            {!hasRealBanner && active.artwork.posterUrl ? (
              <motion.img
                key={`poster-${active.id}`}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={SPRING_CINEMATIC}
                src={active.artwork.posterUrl}
                alt={active.title}
                className="hidden aspect-[2/3] w-44 shrink-0 rounded-[var(--sc-radius-lg)] border border-white/15 object-cover shadow-2xl sm:block md:w-52"
              />
            ) : null}
          </div>

          {/* Carousel Navigation — Bottom-Right Cluster (never overlaps title) */}
          {slides.length > 1 && (
            <div className="absolute right-5 bottom-4 z-20 flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                {slides.map((slide, slideIndex) => {
                  const isCurrent = slideIndex === safeIndex
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      aria-label={`Ir para destaque ${slideIndex + 1}`}
                      onClick={() => setIndex(slideIndex)}
                      className="flex h-7 items-center justify-center border-0 bg-transparent px-0.5 cursor-pointer"
                    >
                      <span
                        className={`relative block h-1.5 overflow-hidden rounded-xs transition-all ${
                          isCurrent ? 'w-8 bg-white/30' : 'w-2.5 bg-white/35 hover:bg-white/60'
                        }`}
                      >
                        {isCurrent && (
                          <motion.span
                            key={`prog-${active.id}-${paused ? 'p' : 'r'}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: paused ? 0.45 : 1 }}
                            transition={{
                              duration: paused ? 0.2 : SLIDE_DURATION_MS / 1000,
                              ease: 'linear',
                            }}
                            style={{ transformOrigin: 'left' }}
                            className="block h-full w-full bg-[var(--sc-accent)]"
                          />
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="hidden items-center gap-1.5 sm:flex">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_TACTILE}
                  aria-label="Destaque anterior"
                  onClick={() => setIndex((current) => (current - 1 + slides.length) % slides.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-[var(--sc-radius-sm)] border border-white/20 bg-black/65 text-white/90 backdrop-blur-md transition hover:border-[var(--sc-accent)] hover:bg-black/85 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_TACTILE}
                  aria-label="Próximo destaque"
                  onClick={() => setIndex((current) => (current + 1) % slides.length)}
                  className="flex h-9 w-9 items-center justify-center rounded-[var(--sc-radius-sm)] border border-white/20 bg-black/65 text-white/90 backdrop-blur-md transition hover:border-[var(--sc-accent)] hover:bg-black/85 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </motion.button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
