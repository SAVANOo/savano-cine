import { Check, Flame, Play, Plus, Trophy } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { playArenaClash, playFanfare } from '../../domain/soundFx'
import { Button } from '../ui/Button'
import { fireCinemaConfetti, type SurpriseCandidate } from './surpriseTypes'

type ArenaBracketStageProps = {
  initialPool: SurpriseCandidate[]
  onOpenCandidate: (entry: SurpriseCandidate, mode: 'play' | 'details') => void
  onToggleWatchlist?: (item: LibraryItem) => void
  onRestart: () => void
}

export function ArenaBracketStage({
  initialPool,
  onOpenCandidate,
  onToggleWatchlist,
  onRestart,
}: ArenaBracketStageProps) {
  const [round, setRound] = useState<SurpriseCandidate[]>(() => initialPool.slice(0, 8))
  const [winners, setWinners] = useState<SurpriseCandidate[]>([])
  const [champion, setChampion] = useState<SurpriseCandidate | null>(null)
  const [hoveredSide, setHoveredSide] = useState<'left' | 'right' | null>(null)
  const [brokenPosters, setBrokenPosters] = useState<Set<string>>(() => new Set())

  const left = round[0] ?? null
  const right = round[1] ?? null
  const totalInRound = round.length + winners.length * 2

  const stageLabel =
    totalInRound <= 2
      ? 'Grande Final'
      : totalInRound <= 4
        ? 'Semifinal'
        : 'Quartas de Final'

  function pickWinner(winner: SurpriseCandidate) {
    const nextWinners = [...winners, winner]
    const remaining = round.slice(2)
    setHoveredSide(null)

    if (remaining.length >= 2) {
      playArenaClash()
      setRound(remaining)
      setWinners(nextWinners)
      return
    }
    const carryOver = remaining.length === 1 ? [...nextWinners, remaining[0]] : nextWinners
    if (carryOver.length === 1) {
      setChampion(carryOver[0])
      setRound([])
      setWinners([])
      playFanfare()
      void fireCinemaConfetti()
      return
    }
    playArenaClash()
    setRound(carryOver)
    setWinners([])
  }

  return (
    <div className="rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
      {champion ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING_CINEMATIC}
          className="relative flex flex-col items-center gap-4 overflow-hidden py-8 text-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full bg-[var(--sc-accent)]/20 blur-3xl"
          />
          <Trophy className="relative z-10 h-10 w-10 text-[var(--sc-accent-text)]" />
          {champion.poster && !brokenPosters.has(champion.poster) && (
            <img
              src={champion.poster}
              alt={champion.title}
              onError={() => setBrokenPosters((prev) => new Set(prev).add(champion.poster!))}
              className="relative z-10 aspect-[2/3] w-36 rounded-[var(--sc-radius-md)] border-2 border-[var(--sc-accent)] object-cover shadow-2xl"
            />
          )}
          <h2 className="relative z-10 m-0 text-2xl font-extrabold text-[var(--sc-text-primary)]">{champion.title}</h2>
          <p className="relative z-10 m-0 max-w-md text-xs text-[var(--sc-text-secondary)]">
            Campeão absoluto do chaveamento para a sessão de hoje.
          </p>
          <div className="relative z-10 flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="lg" onClick={() => onOpenCandidate(champion, 'play')}>
              <Play className="h-4 w-4 fill-current" />
              Assistir Campeão
            </Button>
            {champion.localItem && onToggleWatchlist && (
              <Button variant="secondary" size="lg" onClick={() => onToggleWatchlist(champion.localItem!)}>
                {champion.localItem.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {champion.localItem.inWatchlist ? 'Na minha lista' : 'Minha lista'}
              </Button>
            )}
            <Button variant="secondary" size="lg" onClick={onRestart}>
              Novo Torneio
            </Button>
          </div>
        </motion.div>
      ) : left && right ? (
        <div className="mx-auto flex max-w-4xl flex-col gap-5">
          {/* Live Bracket Progress Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
              <Flame className="h-4 w-4 text-[var(--sc-accent-text)]" />
              Arena 1v1 — {stageLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              {['Quartas', 'Semi', 'Final'].map((step) => {
                const active =
                  (step === 'Quartas' && stageLabel === 'Quartas de Final') ||
                  (step === 'Semi' && stageLabel === 'Semifinal') ||
                  (step === 'Final' && stageLabel === 'Grande Final')
                return (
                  <span
                    key={step}
                    className={`rounded-[var(--sc-radius-sm)] border px-2.5 py-0.5 text-[11px] font-bold transition ${
                      active
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                        : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-muted)]'
                    }`}
                  >
                    {step}
                  </span>
                )
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${left.key}-vs-${right.key}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={SPRING_CINEMATIC}
              className="relative grid gap-4 sm:grid-cols-2"
            >
              {[
                { side: 'left' as const, fighter: left },
                { side: 'right' as const, fighter: right },
              ].map(({ side, fighter }) => {
                const isHovered = hoveredSide === side
                const isOtherHovered = hoveredSide !== null && hoveredSide !== side
                const showPoster = Boolean(fighter.poster && !brokenPosters.has(fighter.poster))
                return (
                  <motion.button
                    key={fighter.key}
                    type="button"
                    onMouseEnter={() => setHoveredSide(side)}
                    onMouseLeave={() => setHoveredSide(null)}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    animate={{
                      opacity: isOtherHovered ? 0.72 : 1,
                    }}
                    transition={SPRING_TACTILE}
                    onClick={() => pickWinner(fighter)}
                    className={`group flex items-stretch gap-4 overflow-hidden rounded-[var(--sc-radius-lg)] border bg-[var(--sc-bg-surface)] p-3.5 text-left transition-colors cursor-pointer ${
                      isHovered ? 'border-[var(--sc-accent)]' : 'border-[var(--sc-border-subtle)] hover:border-[var(--sc-accent)]'
                    }`}
                  >
                    <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-canvas)] sm:w-32">
                      {showPoster ? (
                        <img
                          src={fighter.poster!}
                          alt={fighter.title}
                          onError={() => setBrokenPosters((prev) => new Set(prev).add(fighter.poster!))}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#1b1f2a] to-[#090a0d] p-2.5 text-center text-xs font-bold text-white/85">
                          {fighter.title}
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <div>
                        <span className="inline-block rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--sc-text-muted)]">
                          {fighter.kind === 'movie' ? 'Filme' : 'Série'}
                        </span>
                        <h3 className="mt-2 mb-0 line-clamp-2 text-base font-bold leading-snug text-[var(--sc-text-primary)]">
                          {fighter.title}
                        </h3>
                        <p className="sc-tabular mt-1 mb-0 text-xs text-[var(--sc-text-secondary)]">
                          {fighter.addonName} {fighter.year ? `· ${fighter.year}` : ''}
                        </p>
                        {fighter.overview && (
                          <p className="mt-2 mb-0 line-clamp-3 text-xs leading-relaxed text-[var(--sc-text-muted)]">
                            {fighter.overview}
                          </p>
                        )}
                      </div>
                      <span className="mt-3 text-xs font-bold text-[var(--sc-accent-text)] opacity-85 group-hover:opacity-100">
                        Escolher este →
                      </span>
                    </div>
                  </motion.button>
                )
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      ) : (
        <div className="py-8 text-center">
          <p className="m-0 text-sm text-[var(--sc-text-secondary)]">
            São necessários pelo menos 2 títulos para iniciar a Batalha 1v1.
          </p>
        </div>
      )}
    </div>
  )
}
