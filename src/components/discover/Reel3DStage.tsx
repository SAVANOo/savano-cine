import { Check, Info, Play, Plus, Shuffle, Ticket, Zap } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { SPRING_CINEMATIC, SPRING_TACTILE } from '../../domain/motionPresets'
import { playChargeTick, playReelLock, playReelTick } from '../../domain/soundFx'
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
  const chargePctRef = useRef(0)
  const lastChargeStepRef = useRef(-1)

  const [spinning, setSpinning] = useState(false)
  const [chargePct, setChargePct] = useState(0)
  const [scrollPx, setScrollPx] = useState(0)
  const [stageWidth, setStageWidth] = useState(720)
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null)
  const [winnerCandidate, setWinnerCandidate] = useState<SurpriseCandidate | null>(null)
  const [spinHistory, setSpinHistory] = useState<SurpriseCandidate[]>([])
  const [brokenPosters, setBrokenPosters] = useState<Set<string>>(() => new Set())

  const markPosterBroken = useCallback((url: string) => {
    setBrokenPosters((prev) => {
      if (prev.has(url)) return prev
      const next = new Set(prev)
      next.add(url)
      return next
    })
  }, [])

  const reelPool = useMemo(() => {
    if (candidates.length === 0) return []
    const expanded: SurpriseCandidate[] = []
    while (expanded.length < 76) expanded.push(...candidates)
    return expanded.slice(0, 76)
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

      // Map powerBoost (0..100) to real distance & duration
      let minIdx = 16
      let maxIdx = 20
      let durationMs = 1350
      if (powerBoost >= 75) {
        minIdx = 58
        maxIdx = 66
        durationMs = 2950
      } else if (powerBoost >= 30) {
        minIdx = 36
        maxIdx = 42
        durationMs = 2150
      }
      minIdx = Math.min(reelPool.length - 5, minIdx)
      maxIdx = Math.max(minIdx, Math.min(reelPool.length - 4, maxIdx))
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
          if (powerBoost >= 75) {
            window.setTimeout(() => void fireCinemaConfetti(), 180)
          }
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
    chargePctRef.current = 0
    lastChargeStepRef.current = -1
    const tick = (now: number) => {
      if (chargeStartRef.current === null) return
      const pct = Math.min(100, ((now - chargeStartRef.current) / 1000) * 100)
      chargePctRef.current = pct
      setChargePct(pct)
      const step = Math.floor(pct / 12)
      if (step > lastChargeStepRef.current && pct > 4) {
        lastChargeStepRef.current = step
        playChargeTick(pct / 100)
      }
      if (pct < 100) {
        chargeRafRef.current = requestAnimationFrame(tick)
      }
    }
    chargeRafRef.current = requestAnimationFrame(tick)
  }

  const releaseCharge = () => {
    if (chargeStartRef.current === null) return
    const boost = chargePctRef.current
    chargeStartRef.current = null
    chargePctRef.current = 0
    lastChargeStepRef.current = -1
    if (chargeRafRef.current) cancelAnimationFrame(chargeRafRef.current)
    setChargePct(0)
    launchSpin(boost)
  }

  const centerOffset = stageWidth / 2 - 66
  const isCharging = chargePct > 2
  const effectiveScroll = spinning ? scrollPx : Math.max(0, scrollPx - (chargePct / 100) * 64)

  const buttonLabel = spinning
    ? 'Girando...'
    : isCharging
      ? chargePct >= 75
        ? 'TURBO 3x · Solte!'
        : chargePct >= 35
          ? 'Força média · 2x'
          : 'Carregando · 1x'
      : winnerCandidate
        ? 'Girar de novo'
        : 'Girar Roleta'

  return (
    <div className="flex flex-col gap-5 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)]/90 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-lg font-bold text-[var(--sc-text-primary)]">Projetor 35mm — Roleta Cilíndrica</h2>
          <p className="mt-0.5 mb-0 text-xs text-[var(--sc-text-secondary)]">
            Clique para um giro rápido ou segure para tensionar o tambor e lançar no modo Turbo.
          </p>
        </div>

        <motion.button
          type="button"
          disabled={spinning}
          onPointerDown={beginCharge}
          onPointerUp={releaseCharge}
          onPointerCancel={releaseCharge}
          onPointerLeave={() => {
            if (chargeStartRef.current !== null) releaseCharge()
          }}
          onClick={() => {
            // Keyboard activation (Enter/Space) triggers immediate spin
            if (chargeStartRef.current === null && !spinning) launchSpin(0)
          }}
          animate={{
            scale: isCharging ? 0.97 : 1,
            x: chargePct >= 75 ? [-1.5, 1.5, -1, 1, 0] : 0,
            boxShadow: isCharging
              ? `0 0 ${12 + Math.round(chargePct * 0.25)}px rgba(245, 158, 11, ${0.28 + (chargePct / 100) * 0.45})`
              : '0 4px 16px rgba(0,0,0,0.2)',
          }}
          transition={
            chargePct >= 75
              ? { x: { repeat: Infinity, duration: 0.16 }, scale: SPRING_TACTILE }
              : SPRING_TACTILE
          }
          className="relative inline-flex min-h-12 min-w-[216px] select-none items-center justify-center gap-2 overflow-hidden rounded-[var(--sc-radius-md)] border border-[var(--sc-accent)] bg-[var(--sc-accent)] px-5 text-sm font-extrabold text-[var(--sc-accent-ink)] transition-opacity disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {/* Energetic charge fill overlay */}
          {isCharging && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-amber-300/45 via-yellow-200/70 to-white/80 transition-[width] duration-75"
              style={{ width: `${chargePct}%` }}
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-2">
            {chargePct >= 75 ? <Zap className="h-4 w-4 fill-current" /> : <Shuffle className="h-4 w-4" />}
            <span>{buttonLabel}</span>
          </span>
        </motion.button>
      </div>

      {/* 3D Cylindrical Drum Stage */}
      <div
        ref={stageRef}
        className="sc-perspective-1000 relative h-64 overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-canvas)]"
      >
        {/* Drum Tension HUD while holding */}
        <AnimatePresence>
          {isCharging && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="sc-mono pointer-events-none absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-[var(--sc-accent)]/60 bg-black/80 px-3 py-1 text-[11px] font-bold text-[var(--sc-accent-text)] backdrop-blur-md"
            >
              <Zap className="h-3 w-3 fill-current" />
              Tensão do tambor · {Math.round(chargePct)}%
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Projector Needle */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-1/2 z-30 w-0.5 -translate-x-1/2 bg-[var(--sc-accent)] transition-shadow ${
            isCharging ? 'shadow-[0_0_16px_rgba(245,158,11,0.95)]' : ''
          }`}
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
            const x = idx * SLOT_STRIDE - effectiveScroll
            const distFromCenter = x - centerOffset
            if (x < -220 || x > stageWidth + 220) return null

            const normalized = Math.max(-1, Math.min(1, distFromCenter / (stageWidth * 0.48)))
            const rotateY = -normalized * 32
            const scale = 1 - Math.abs(normalized) * 0.22
            const opacity = 1 - Math.abs(normalized) * 0.55
            const isWinner = winnerIndex === idx
            const showPoster = Boolean(item.poster && !brokenPosters.has(item.poster))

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
                  {showPoster ? (
                    <img
                      src={item.poster!}
                      alt={item.title}
                      className="h-full w-full object-cover"
                      onError={() => markPosterBroken(item.poster!)}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-[#1b1f2a] via-[#12141a] to-[#090a0d] p-2 text-center">
                      <span className="line-clamp-3 text-[11px] font-semibold text-white/90">{item.title}</span>
                      {item.year && <span className="sc-tabular mt-1 text-[10px] text-white/55">{item.year}</span>}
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

      {/* Static, Straight Golden Ticket Winner Card */}
      <AnimatePresence mode="wait">
        {winnerCandidate && (
          <motion.div
            key={winnerCandidate.key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_CINEMATIC}
            className="relative flex flex-col gap-4 overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-accent)]/55 bg-gradient-to-br from-[var(--sc-accent-soft)] via-[var(--sc-bg-surface)] to-[var(--sc-bg-elevated)] p-5 shadow-[var(--sc-shadow-card)] sm:flex-row sm:items-center"
          >
            {/* Spotlight Beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-[var(--sc-accent)]/15 blur-3xl"
            />
            {winnerCandidate.poster && !brokenPosters.has(winnerCandidate.poster) ? (
              <img
                src={winnerCandidate.poster}
                alt={winnerCandidate.title}
                onError={() => markPosterBroken(winnerCandidate.poster!)}
                className="relative z-10 aspect-[2/3] w-28 shrink-0 rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 object-cover shadow-xl"
              />
            ) : (
              <div className="relative z-10 flex aspect-[2/3] w-28 shrink-0 flex-col items-center justify-center rounded-[var(--sc-radius-sm)] border border-[var(--sc-accent)]/40 bg-[#12141a] p-2 text-center shadow-xl">
                <span className="line-clamp-3 text-xs font-bold text-white/90">{winnerCandidate.title}</span>
              </div>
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
                    ? 'border-[var(--sc-accent)] bg-[var(--sc-accent-soft)] text-[var(--sc-accent-text)]'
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
