import { Check, Info, Play, Plus, Shuffle, Ticket } from 'lucide-react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { playReelLock, playReelTick } from '../../domain/soundFx'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { fireCinemaConfetti, type SurpriseCandidate } from './surpriseTypes'

type Reel3DStageProps = {
  candidates: SurpriseCandidate[]
  onOpenCandidate: (entry: SurpriseCandidate, mode: 'play' | 'details') => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

const SLOT_STRIDE = 148 // card width (132px) + gap (16px)

export function Reel3DStage({ candidates, onOpenCandidate, onToggleWatchlist }: Reel3DStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const chargeRafRef = useRef<number | null>(null)
  const chargeStartRef = useRef<number | null>(null)

  const [spinning, setSpinning] = useState(false)
  const [chargePct, setChargePct] = useState(0)
  const [scrollPx, setScrollPx] = useState(0)
  const [stageWidth, setStageWidth] = useState(720)
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null)
  const [winnerCandidate, setWinnerCandidate] = useState<SurpriseCandidate | null>(null)
  const [spinHistory, setSpinHistory] = useState<SurpriseCandidate[]>([])

  // 3D Tilt for Golden Ticket Winner
  const ticketX = useMotionValue(0)
  const ticketY = useMotionValue(0)
  const ticketRotateX = useSpring(useTransform(ticketY, [-0.5, 0.5], [7, -7]), SPRING_TACTILE)
  const ticketRotateY = useSpring(useTransform(ticketX, [-0.5, 0.5], [-8, 8]), SPRING_TACTILE)

  const reelPool = useMemo(() => {
    if (candidates.length === 0) return []
    const expanded: SurpriseCandidate[] = []
    while (expanded.length < 36) expanded.push(...candidates)
    return expanded.slice(0, 40)
  }, [candidates])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => setStageWidth(el.clientWidth || 720)
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (chargeRafRef.current) cancelAnimationFrame(chargeRafRef.current)
    }
  }, [])

  const launchSpin = useCallback(
    (powerBoost = 0) => {
      if (spinning || reelPool.length === 0) return
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

      setSpinning(true)
      setWinnerIndex(null)
      setWinnerCandidate(null)

      const minIdx = Math.min(reelPool.length - 5, 18 + Math.round((powerBoost / 100) * 8))
      const maxIdx = Math.max(minIdx, reelPool.length - 5)
      const targetIdx = minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1))

      const centerOffset = stageWidth / 2 - 66
      const targetScroll = Math.max(0, targetIdx * SLOT_STRIDE - centerOffset)

      if (reducedMotion) {
        setScrollPx(targetScroll)
        const picked = reelPool[targetIdx] ?? null
        setWinnerIndex(targetIdx)
        setWinnerCandidate(picked)
        if (picked) {
          setSpinHistory((prev) => [picked, ...prev.filter((item) => item.key !== picked.key)].slice(0, 6))
        }
        setSpinning(false)
        return
      }

      const startScroll = 0
      const durationMs = 1750 + Math.round((powerBoost / 100) * 550)
      const startTime = performance.now()
      let lastTickSlot = -1

      const step = (now: number) => {
        const elapsed = now - startTime
        const t = Math.min(1, elapsed / durationMs)
        // Quartic ease-out for heavy 35mm reel deceleration
        const eased = 1 - Math.pow(1 - t, 4)
        const current = startScroll + (targetScroll - startScroll) * eased
        setScrollPx(current)

        const currentCenterSlot = Math.round((current + centerOffset) / SLOT_STRIDE)
        if (currentCenterSlot !== lastTickSlot) {
          lastTickSlot = currentCenterSlot
          playReelTick(1 - t * 0.7)
        }

        if (t < 1) {
          rafRef.current = requestAnimationFrame(step)
        } else {
          const picked = reelPool[targetIdx] ?? null
          setWinnerIndex(targetIdx)
          setWinnerCandidate(picked)
          if (picked) {
            setSpinHistory((prev) => [picked, ...prev.filter((item) => item.key !== picked.key)].slice(0, 6))
          }
          playReelLock()
          void fireCinemaConfetti()
          setSpinning(false)
        }
      }

      rafRef.current = requestAnimationFrame(step)
    },
    [reelPool, spinning, stageWidth],
  )

  const beginCharge = () => {
    if (spinning) return
    chargeStartRef.current = performance.now()
    const tick = (now: number) => {
      if (chargeStartRef.current === null) return
      const pct = Math.min(100, ((now - chargeStartRef.current) / 900) * 100)
      setChargePct(pct)
      if (pct < 100) {
        chargeRafRef.current = requestAnimationFrame(tick)
      }
    }
    chargeRafRef.current = requestAnimationFrame(tick)
  }

  const releaseCharge = () => {
    if (chargeStartRef.current === null) return
    const boost = chargePct
    chargeStartRef.current = null
    if (chargeRafRef.current) cancelAnimationFrame(chargeRafRef.current)
    setChargePct(0)
    launchSpin(boost)
  }

  const centerOffset = stageWidth / 2 - 66

  return (
    <div className="flex flex-col gap-5 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-lg font-bold text-[var(--sc-text-primary)]">Projetor 35mm — Roleta Cilíndrica</h2>
          <p className="mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
            Clique para girar ou segure o botão para acumular força no tambor.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Button
            variant="primary"
            size="lg"
            disabled={spinning}
            onPointerDown={beginCharge}
            onPointerUp={releaseCharge}
            onPointerLeave={() => {
              if (chargeStartRef.current !== null) releaseCharge()
            }}
            onClick={() => {
              // Keyboard activation (Enter/Space) triggers immediate spin
              if (chargeStartRef.current === null && !spinning) launchSpin(0)
            }}
          >
            <Shuffle className="h-4 w-4" />
            {spinning ? 'Girando...' : winnerCandidate ? 'Girar de novo' : 'Girar Roleta'}
          </Button>
          {chargePct > 4 && (
            <div className="h-1 w-32 overflow-hidden rounded-full bg-[var(--sc-bg-surface)]">
              <div
                className="h-full bg-[var(--sc-accent)] transition-[width] duration-75"
                style={{ width: `${chargePct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* 3D Cylindrical Drum Stage */}
      <div
        ref={stageRef}
        className="sc-perspective-1000 relative h-64 overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-canvas)]"
      >
        {/* Center Projector Needle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-0.5 -translate-x-1/2 bg-[var(--sc-accent)]"
        >
          <span className="absolute top-0 left-1/2 -translate-x-1/2 border-x-[8px] border-t-[10px] border-x-transparent border-t-[var(--sc-accent)]" />
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 border-x-[8px] border-b-[10px] border-x-transparent border-b-[var(--sc-accent)]" />
        </div>

        {/* Lateral Vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[var(--sc-bg-canvas)] via-transparent to-[var(--sc-bg-canvas)] opacity-75"
        />

        {/* Drum Track */}
        <div className="relative h-full w-full">
          {reelPool.map((item, idx) => {
            const x = idx * SLOT_STRIDE - scrollPx
            const distFromCenter = x - centerOffset
            // Skip rendering items way outside the stage
            if (x < -220 || x > stageWidth + 220) return null

            const normalized = Math.max(-1, Math.min(1, distFromCenter / (stageWidth * 0.48)))
            const rotateY = -normalized * 32
            const scale = 1 - Math.abs(normalized) * 0.22
            const opacity = 1 - Math.abs(normalized) * 0.55
            const isWinner = winnerIndex === idx

            return (
              <div
                key={`${item.key}-${idx}`}
                data-reel-idx={idx}
                style={{
                  transform: `translate3d(${x}px, -50%, 0) perspective(900px) rotateY(${rotateY}deg) scale(${isWinner ? 1.06 : scale})`,
                  opacity: isWinner ? 1 : opacity,
                  zIndex: Math.round((1 - Math.abs(normalized)) * 20),
                }}
                className={`absolute top-1/2 left-0 w-[132px] rounded-[var(--sc-radius-md)] border p-2 transition-colors will-change-transform ${
                  isWinner
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] shadow-[0_0_28px_rgba(245,158,11,0.28)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]'
                }`}
              >
                <div className="aspect-[2/3] w-full overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-elevated)]">
                  {item.poster ? (
                    <img src={item.poster} alt={item.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center p-2 text-center text-[11px] font-semibold text-[var(--sc-text-secondary)]">
                      {item.title}
                    </div>
                  )}
                </div>
                <p className="mt-1.5 mb-0 truncate text-xs font-semibold text-[var(--sc-text-primary)]">{item.title}</p>
                <p className="sc-tabular m-0 truncate text-[10px] text-[var(--sc-text-muted)]">
                  {item.year || item.addonName}
                </p>
              </div>
            )
          })}
        </div>
      </div>

      {/* Golden Ticket 3D Winner Reveal */}
      <AnimatePresence mode="wait">
        {winnerCandidate && (
          <motion.div
            key={winnerCandidate.key}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={SPRING_CINEMATIC}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              ticketX.set((e.clientX - rect.left) / rect.width - 0.5)
              ticketY.set((e.clientY - rect.top) / rect.height - 0.5)
            }}
            onPointerLeave={() => {
              ticketX.set(0)
              ticketY.set(0)
            }}
            style={{ rotateX: ticketRotateX, rotateY: ticketRotateY, transformPerspective: 900 }}
            className="relative flex flex-col gap-4 overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-accent)]/55 bg-gradient-to-br from-[var(--sc-accent-soft)] via-[var(--sc-bg-surface)] to-[var(--sc-bg-elevated)] p-5 shadow-[var(--sc-shadow-card)] sm:flex-row sm:items-center"
          >
            {/* Spotlight Beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-[var(--sc-accent)]/15 blur-3xl"
            />
            {winnerCandidate.poster && (
              <img
                src={winnerCandidate.poster}
                alt={winnerCandidate.title}
                className="relative z-10 aspect-[2/3] w-28 shrink-0 rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 object-cover shadow-xl"
              />
            )}
            <div className="relative z-10 min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sc-accent)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--sc-accent-ink)]">
                  <Ticket className="h-3 w-3" />
                  Sessão Sorteada
                </span>
                <Badge tone="neutral">{winnerCandidate.kind === 'movie' ? 'Filme' : 'Série'}</Badge>
                <Badge tone="neutral">{winnerCandidate.addonName}</Badge>
                {winnerCandidate.year && <Badge tone="neutral" className="sc-tabular">{winnerCandidate.year}</Badge>}
              </div>
              <h3 className="m-0 text-xl font-extrabold text-[var(--sc-text-primary)]">{winnerCandidate.title}</h3>
              {winnerCandidate.overview && (
                <p className="mt-1.5 mb-0 line-clamp-2 text-xs leading-relaxed text-[var(--sc-text-secondary)]">
                  {winnerCandidate.overview}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" size="md" onClick={() => onOpenCandidate(winnerCandidate, 'play')}>
                  <Play className="h-4 w-4 fill-current" />
                  Assistir agora
                </Button>
                <Button variant="secondary" size="md" onClick={() => onOpenCandidate(winnerCandidate, 'details')}>
                  <Info className="h-4 w-4" />
                  Detalhes
                </Button>
                {winnerCandidate.localItem && onToggleWatchlist && (
                  <Button variant="secondary" size="md" onClick={() => onToggleWatchlist(winnerCandidate.localItem!)}>
                    {winnerCandidate.localItem.inWatchlist ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {winnerCandidate.localItem.inWatchlist ? 'Na minha lista' : 'Minha lista'}
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {spinHistory.length > 0 && (
        <div className="border-t border-[var(--sc-border-subtle)] pt-3">
          <p className="mt-0 mb-2 text-xs font-semibold text-[var(--sc-text-muted)]">
            Sorteados nesta sessão <span className="sc-tabular">({spinHistory.length})</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {spinHistory.map((item) => (
              <button
                key={`hist-${item.key}`}
                type="button"
                onClick={() => setWinnerCandidate(item)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-[var(--sc-radius-md)] border px-3 text-xs font-semibold transition cursor-pointer ${
                  winnerCandidate?.key === item.key
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent)]'
                    : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                }`}
              >
                <span className="max-w-44 truncate">{item.title}</span>
                {item.year && <span className="sc-tabular text-[10px] opacity-75">{item.year}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
