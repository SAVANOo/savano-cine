import { Check, Info, Lock, Play, Plus, RefreshCw, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { playCardFlip, playFanfare } from '../../domain/soundFx'
import { translateGenre } from '../../domain/uiHelpers'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { fireCinemaConfetti, type SurpriseCandidate } from './surpriseTypes'

type SecretEnvelopeStageProps = {
  candidates: SurpriseCandidate[]
  onOpenCandidate: (entry: SurpriseCandidate, mode: 'play' | 'details') => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

function buildClue(entry: SurpriseCandidate): string {
  if (!entry.overview) return 'Uma sessão misteriosa aguarda por trás do lacre.'
  // Mask any direct mention of the title words to keep the blind reveal fun
  const cleanTitle = entry.title.trim()
  const masked = cleanTitle.length >= 4
    ? entry.overview.replace(new RegExp(cleanTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '■■■')
    : entry.overview
  return masked.length > 95 ? `${masked.slice(0, 92).trim()}…` : masked
}

export function SecretEnvelopeStage({
  candidates,
  onOpenCandidate,
  onToggleWatchlist,
}: SecretEnvelopeStageProps) {
  const [shuffleKey, setShuffleKey] = useState(0)
  const [openedIdx, setOpenedIdx] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)

  const envelopes = useMemo(() => {
    if (candidates.length === 0) return []
    const offset = (shuffleKey * 5) % candidates.length
    const rotated = [...candidates.slice(offset), ...candidates.slice(0, offset)]
    return rotated.slice(0, Math.min(5, rotated.length))
  }, [candidates, shuffleKey])

  const picked = openedIdx !== null ? envelopes[openedIdx] ?? null : null

  function chooseEnvelope(idx: number) {
    if (openedIdx !== null) return
    setOpenedIdx(idx)
    setRevealed(false)
    playCardFlip()
    window.setTimeout(() => {
      setRevealed(true)
      playFanfare()
      void fireCinemaConfetti()
    }, 260)
  }

  function resetEnvelopes() {
    setOpenedIdx(null)
    setRevealed(false)
    setShuffleKey((n) => n + 1)
  }

  return (
    <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 flex items-center gap-2 text-lg font-bold text-[var(--sc-text-primary)]">
            <Sparkles className="h-4 w-4 text-[var(--sc-accent-text)]" />
            Sessão Secreta — Escolha às Cegas
          </h2>
          <p className="mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
            Leia apenas as pistas e rompa o lacre de um envelope para descobrir sua sessão.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={resetEnvelopes}>
          <RefreshCw className="h-3.5 w-3.5" />
          Novos envelopes
        </Button>
      </div>

      <AnimatePresence mode="wait">
        {picked ? (
          <motion.div
            key={`opened-${picked.key}`}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING_CINEMATIC}
            className="sc-perspective-1000 mx-auto max-w-xl py-4"
          >
            <motion.div
              animate={{ rotateY: revealed ? 0 : 180 }}
              transition={SPRING_CINEMATIC}
              className="relative overflow-hidden rounded-[var(--sc-radius-xl)] border-2 border-[var(--sc-accent)] bg-gradient-to-br from-[var(--sc-accent-soft)] via-[var(--sc-bg-surface)] to-[var(--sc-bg-elevated)] p-6 shadow-2xl"
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                {picked.poster && (
                  <img
                    src={picked.poster}
                    alt={picked.title}
                    className="aspect-[2/3] w-32 shrink-0 rounded-[var(--sc-radius-md)] border border-[var(--sc-accent)]/40 object-cover shadow-xl"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    <Badge tone="accent">Lacre Rompido</Badge>
                    <Badge tone="neutral">{picked.kind === 'movie' ? 'Filme' : 'Série'}</Badge>
                    {picked.year && <Badge tone="neutral" className="sc-tabular">{picked.year}</Badge>}
                  </div>
                  <h3 className="m-0 text-2xl font-extrabold text-[var(--sc-text-primary)]">{picked.title}</h3>
                  {picked.overview && (
                    <p className="mt-2 mb-0 line-clamp-3 text-xs leading-relaxed text-[var(--sc-text-secondary)]">
                      {picked.overview}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="primary" size="md" onClick={() => onOpenCandidate(picked, 'play')}>
                      <Play className="h-4 w-4 fill-current" />
                      Assistir agora
                    </Button>
                    <Button variant="secondary" size="md" onClick={() => onOpenCandidate(picked, 'details')}>
                      <Info className="h-4 w-4" />
                      Detalhes
                    </Button>
                    {picked.localItem && onToggleWatchlist && (
                      <Button variant="secondary" size="md" onClick={() => onToggleWatchlist(picked.localItem!)}>
                        {picked.localItem.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        {picked.localItem.inWatchlist ? 'Na minha lista' : 'Minha lista'}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key={`deck-${shuffleKey}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5"
          >
            {envelopes.map((item, idx) => (
              <motion.button
                key={`${item.key}-${idx}`}
                type="button"
                whileHover={{ y: -6, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TACTILE}
                onClick={() => chooseEnvelope(idx)}
                className="group relative flex min-h-[210px] flex-col justify-between rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] p-4 text-left shadow-[var(--sc-shadow-card)] transition-colors hover:border-[var(--sc-accent)] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="sc-tabular text-[11px] font-bold text-[var(--sc-accent-text)]">
                    Envelope #{idx + 1}
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)] transition group-hover:scale-110">
                    <Lock className="h-3.5 w-3.5" />
                  </span>
                </div>

                <div className="my-3 space-y-2">
                  <div className="flex flex-wrap gap-1">
                    <Badge tone="neutral">{item.kind === 'movie' ? 'Filme' : 'Série'}</Badge>
                    {item.year && <Badge tone="neutral" className="sc-tabular">{item.year}</Badge>}
                  </div>
                  <p className="m-0 line-clamp-3 text-xs leading-relaxed text-[var(--sc-text-secondary)]">
                    “{buildClue(item)}”
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[var(--sc-border-subtle)] pt-2 text-[10px] font-semibold text-[var(--sc-text-muted)]">
                  <span className="truncate">
                    {item.genres.slice(0, 2).map(translateGenre).join(' · ') || item.addonName}
                  </span>
                  {item.rating ? <span className="sc-tabular text-[var(--sc-accent-text)]">★ {item.rating.toFixed(1)}</span> : null}
                </div>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
