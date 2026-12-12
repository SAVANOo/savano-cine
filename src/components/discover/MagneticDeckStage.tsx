import { ChevronRight, Heart, Play, RotateCcw, Star, Swords, ThumbsDown, ThumbsUp } from 'lucide-react'
import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { playCardFlip, playCardSwipe } from '../../domain/soundFx'
import { translateGenre } from '../../domain/uiHelpers'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import type { SurpriseCandidate } from './surpriseTypes'

type MagneticDeckStageProps = {
  candidates: SurpriseCandidate[]
  onOpenCandidate: (entry: SurpriseCandidate, mode: 'play' | 'details') => void
  onSendToArena?: (picks: SurpriseCandidate[]) => void
}

export function MagneticDeckStage({ candidates, onOpenCandidate, onSendToArena }: MagneticDeckStageProps) {
  const [swipeIndex, setSwipeIndex] = useState(0)
  const [likedPicks, setLikedPicks] = useState<SurpriseCandidate[]>([])
  const [flipped, setFlipped] = useState(false)

  const dragX = useMotionValue(0)
  const rotate = useTransform(dragX, [-220, 0, 220], [-14, 0, 14])
  const likeOpacity = useTransform(dragX, [25, 110], [0, 1])
  const nopeOpacity = useTransform(dragX, [-110, -25], [1, 0])

  const activeCard = candidates[swipeIndex] ?? null
  const stackCards = candidates.slice(swipeIndex, swipeIndex + 4)

  function handleDecision(liked: boolean) {
    if (!activeCard) return
    playCardSwipe(liked)
    if (liked) {
      setLikedPicks((prev) => (prev.some((p) => p.key === activeCard.key) ? prev : [...prev, activeCard]))
    }
    setFlipped(false)
    dragX.set(0)
    setSwipeIndex((prev) => prev + 1)
  }

  function resetDeck() {
    setSwipeIndex(0)
    setLikedPicks([])
    setFlipped(false)
    dragX.set(0)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        handleDecision(false)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        handleDecision(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="flex flex-col items-center rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-6 backdrop-blur-md">
        {activeCard ? (
          <>
            <div className="sc-perspective-1000 relative h-[430px] w-full max-w-xs">
              <AnimatePresence>
                {stackCards
                  .slice()
                  .reverse()
                  .map((card, revIdx) => {
                    const depth = stackCards.length - 1 - revIdx
                    const isTop = depth === 0

                    return (
                      <motion.div
                        key={card.key}
                        style={
                          isTop
                            ? { x: dragX, rotate, zIndex: 30 }
                            : { zIndex: 20 - depth }
                        }
                        initial={{ scale: 0.92, y: 24, opacity: 0 }}
                        animate={{
                          scale: 1 - depth * 0.045,
                          y: depth * 12,
                          opacity: 1 - depth * 0.16,
                        }}
                        exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.18 } }}
                        transition={SPRING_CINEMATIC}
                        drag={isTop && !flipped ? 'x' : false}
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.85}
                        onDragEnd={(_, info) => {
                          if (info.offset.x > 90 || info.velocity.x > 450) {
                            handleDecision(true)
                          } else if (info.offset.x < -90 || info.velocity.x < -450) {
                            handleDecision(false)
                          }
                        }}
                        className={`absolute inset-0 select-none ${isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
                      >
                        {/* 3D Flip Container */}
                        <motion.div
                          animate={{ rotateY: isTop && flipped ? 180 : 0 }}
                          transition={SPRING_TACTILE}
                          className="sc-preserve-3d relative h-full w-full"
                        >
                          {/* Front Face */}
                          <div className="sc-backface-hidden absolute inset-0 flex flex-col overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] p-2.5 shadow-[var(--sc-shadow-card)]">
                            {isTop && (
                              <>
                                <motion.span
                                  style={{ opacity: likeOpacity }}
                                  className="pointer-events-none absolute top-6 left-5 z-20 -rotate-12 rounded-md border-4 border-emerald-400 bg-black/75 px-3 py-1 text-lg font-black tracking-wider text-emerald-400"
                                >
                                  VOU VER
                                </motion.span>
                                <motion.span
                                  style={{ opacity: nopeOpacity }}
                                  className="pointer-events-none absolute top-6 right-5 z-20 rotate-12 rounded-md border-4 border-amber-400 bg-black/75 px-3 py-1 text-lg font-black tracking-wider text-amber-400"
                                >
                                  PASSO
                                </motion.span>
                              </>
                            )}

                            <div className="relative flex-1 overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-canvas)]">
                              {card.poster ? (
                                <img
                                  src={card.poster}
                                  alt={card.title}
                                  className="pointer-events-none h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center p-4 text-center text-sm font-bold text-[var(--sc-text-secondary)]">
                                  {card.title}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2.5 px-1">
                              <div className="min-w-0">
                                <h3 className="m-0 truncate text-sm font-bold text-[var(--sc-text-primary)]">{card.title}</h3>
                                <p className="sc-tabular mt-0.5 mb-0 truncate text-[11px] text-[var(--sc-text-secondary)]">
                                  {card.addonName} {card.year ? `· ${card.year}` : ''}
                                </p>
                              </div>
                              {isTop && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    playCardFlip()
                                    setFlipped(true)
                                  }}
                                  className="shrink-0 rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--sc-text-primary)] hover:border-[var(--sc-accent)] cursor-pointer"
                                >
                                  Sinopse
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Back Face (3D Flipped) */}
                          <div className="sc-backface-hidden sc-rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-accent)]/60 bg-[var(--sc-bg-elevated)] p-5 shadow-[var(--sc-shadow-card)]">
                            <div className="space-y-3 overflow-y-auto pr-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone="accent">{card.kind === 'movie' ? 'Filme' : 'Série'}</Badge>
                                {card.year && <Badge tone="neutral" className="sc-tabular">{card.year}</Badge>}
                                {card.rating ? (
                                  <Badge tone="neutral" className="sc-tabular">
                                    <Star className="mr-1 h-3 w-3 fill-current text-[var(--sc-accent-text)]" />
                                    {card.rating.toFixed(1)}
                                  </Badge>
                                ) : null}
                              </div>
                              <h3 className="m-0 text-lg font-extrabold text-[var(--sc-text-primary)]">{card.title}</h3>
                              {card.genres.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {card.genres.slice(0, 4).map((g) => (
                                    <span
                                      key={g}
                                      className="rounded-full bg-[var(--sc-bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sc-text-secondary)]"
                                    >
                                      {translateGenre(g)}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <p className="m-0 text-xs leading-relaxed text-[var(--sc-text-secondary)]">
                                {card.overview || 'Título selecionado do seu catálogo pronto para reprodução.'}
                              </p>
                            </div>

                            <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[var(--sc-border-subtle)]">
                              <Button
                                variant="primary"
                                size="sm"
                                className="flex-1"
                                onClick={() => onOpenCandidate(card, 'play')}
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                                Assistir
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  playCardFlip()
                                  setFlipped(false)
                                }}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Capa
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      </motion.div>
                    )
                  })}
              </AnimatePresence>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <Button variant="secondary" size="lg" onClick={() => handleDecision(false)}>
                <ThumbsDown className="h-4 w-4" />
                Pular
              </Button>
              <Button variant="primary" size="lg" onClick={() => handleDecision(true)}>
                <ThumbsUp className="h-4 w-4" />
                Curti
              </Button>
            </div>
            <p className="sc-tabular mt-3 mb-0 text-xs text-[var(--sc-text-muted)]">
              Carta {swipeIndex + 1} de {candidates.length} · Arraste ou use as setas ← / →
            </p>
          </>
        ) : (
          <div className="py-12 text-center">
            <p className="m-0 text-sm text-[var(--sc-text-secondary)]">Você percorreu todas as cartas desta rodada.</p>
            <Button variant="primary" size="md" className="mt-4" onClick={resetDeck}>
              Recomeçar pilha
            </Button>
          </div>
        )}
      </div>

      {/* Matches Panel */}
      <div className="flex flex-col justify-between rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
              <Heart className="h-4 w-4 text-[var(--sc-accent-text)]" />
              Matches da Sessão
            </h2>
            <span className="sc-tabular text-xs font-semibold text-[var(--sc-text-muted)]">{likedPicks.length}</span>
          </div>
          {likedPicks.length === 0 ? (
            <p className="m-0 text-xs text-[var(--sc-text-muted)]">
              Curta os títulos à esquerda para montar sua shortlist da noite.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <AnimatePresence>
                {likedPicks.map((item) => (
                  <motion.button
                    key={item.key}
                    type="button"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={SPRING_TACTILE}
                    onClick={() => onOpenCandidate(item, 'play')}
                    className="flex items-center justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 py-2 text-left transition hover:border-[var(--sc-accent)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-semibold text-[var(--sc-text-primary)]">{item.title}</p>
                      <p className="sc-tabular m-0 text-[11px] text-[var(--sc-text-muted)]">{item.addonName}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sc-accent-text)]" />
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {likedPicks.length >= 2 && onSendToArena && (
          <Button
            variant="primary"
            size="md"
            className="mt-5 w-full"
            onClick={() => onSendToArena(likedPicks)}
          >
            <Swords className="h-4 w-4" />
            Desempatar Matches na Batalha 1v1
          </Button>
        )}
      </div>
    </div>
  )
}
