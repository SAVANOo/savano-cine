import NumberFlow from '@number-flow/react'
import { motion, useSpring } from 'motion/react'
import { useRef, useState } from 'react'
import { SPRING_TACTILE } from '../../domain/motionPresets'

type HoverPreviewState = {
  seconds: number
  percent: number
  bucket: number
  imgOk: boolean
}

type ChapterItem = {
  title: string
  startSec: number
  endSec: number
}

type CinemaScrubberProps = {
  mediaId?: string
  onlineStreamUrl?: string
  currentTime: number
  effectiveDuration: number
  scrubValue: number | null
  bufferedPct: number
  torrentProgress?: number
  playbackRate: number
  nowEpochMs: number
  chapters?: ChapterItem[]
  formatClock: (sec: number) => string
  onScrubChange: (val: number) => void
  onScrubCommit: () => void
}

/** Elastic 35mm film scrubber with velocity-reactive thumbnail tilt, chapters, and NumberFlow ETA. */
export function CinemaScrubber({
  mediaId,
  onlineStreamUrl,
  currentTime,
  effectiveDuration,
  scrubValue,
  bufferedPct,
  torrentProgress = 0,
  playbackRate,
  nowEpochMs,
  chapters = [],
  formatClock,
  onScrubChange,
  onScrubCommit,
}: CinemaScrubberProps) {
  const [hovered, setHovered] = useState(false)
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewState | null>(null)
  const hoverTimerRef = useRef<number | null>(null)
  const lastMouseXRef = useRef<number | null>(null)
  const previewTilt = useSpring(0, SPRING_TACTILE)

  const displayTime = scrubValue ?? currentTime
  const maxVal = effectiveDuration || Math.max(currentTime + 60, 100)
  const progressPct = maxVal > 0 ? Math.max(0, Math.min(100, (displayTime / maxVal) * 100)) : 0

  const finishDate =
    effectiveDuration > displayTime
      ? new Date(nowEpochMs + ((effectiveDuration - displayTime) / playbackRate) * 1000)
      : null
  const finishHours = finishDate ? finishDate.getHours() : 0
  const finishMinutes = finishDate ? finishDate.getMinutes() : 0

  return (
    <div className="pointer-events-auto flex items-center gap-3">
      <span className="sc-mono w-12 text-right text-xs font-medium text-white/90">
        {formatClock(displayTime)}
      </span>

      <div
        className="group/scrub relative flex h-7 flex-1 items-center"
        onMouseEnter={() => setHovered(true)}
        onMouseMove={(event) => {
          if (!effectiveDuration || effectiveDuration <= 0) return
          const rect = event.currentTarget.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
          const seconds = Math.round(ratio * effectiveDuration)
          const bucket = Math.floor(seconds / 5) * 5
          const percent = Math.max(6, Math.min(94, ratio * 100))

          if (lastMouseXRef.current !== null) {
            const dx = event.clientX - lastMouseXRef.current
            previewTilt.set(Math.max(-9, Math.min(9, dx * 0.45)))
          }
          lastMouseXRef.current = event.clientX

          if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
          setHoverPreview((prev) => ({
            seconds,
            percent,
            bucket: prev?.bucket ?? bucket,
            imgOk: prev?.imgOk ?? true,
          }))
          hoverTimerRef.current = window.setTimeout(() => {
            previewTilt.set(0)
            setHoverPreview((prev) => (prev ? { ...prev, bucket, imgOk: true } : null))
          }, 110)
        }}
        onMouseLeave={() => {
          setHovered(false)
          lastMouseXRef.current = null
          previewTilt.set(0)
          if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
          setHoverPreview(null)
        }}
      >
        {hoverPreview && (
          <motion.div
            style={{ left: `${hoverPreview.percent}%`, rotate: previewTilt }}
            className="pointer-events-none absolute bottom-9 z-40 flex -translate-x-1/2 flex-col items-center gap-1 rounded-[var(--sc-radius-md)] border border-white/25 bg-[#0b0d13]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md"
          >
            {(mediaId || onlineStreamUrl) && hoverPreview.imgOk ? (
              <>
                <img
                  src={
                    mediaId
                      ? `/api/media/${encodeURIComponent(mediaId)}/thumbnail?t=${hoverPreview.bucket}`
                      : `/api/addons/stream-thumbnail?url=${encodeURIComponent(onlineStreamUrl!)}&t=${hoverPreview.bucket}`
                  }
                  alt=""
                  className="h-20 w-36 rounded object-cover"
                  onError={() => setHoverPreview((prev) => (prev ? { ...prev, imgOk: false } : null))}
                />
                {(() => {
                  const ch = chapters.find((c) => hoverPreview.seconds >= c.startSec && hoverPreview.seconds < c.endSec)
                  return ch ? (
                    <span className="max-w-36 truncate text-[10px] font-semibold text-[var(--sc-accent-text)]">
                      {ch.title}
                    </span>
                  ) : null
                })()}
                <span className="sc-mono text-[11px] font-semibold text-white">
                  {formatClock(hoverPreview.seconds)}
                </span>
              </>
            ) : (
              <div className="flex flex-col items-center gap-0.5">
                {(() => {
                  const ch = chapters.find((c) => hoverPreview.seconds >= c.startSec && hoverPreview.seconds < c.endSec)
                  return ch ? (
                    <span className="max-w-44 truncate text-[10px] font-semibold text-[var(--sc-accent-text)]">
                      {ch.title}
                    </span>
                  ) : null
                })()}
                <span className="sc-mono flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-white">
                  <span>{formatClock(hoverPreview.seconds)}</span>
                  {effectiveDuration > 0 && (
                    <span className="text-white/55">
                      · {Math.round((hoverPreview.seconds / effectiveDuration) * 100)}%
                    </span>
                  )}
                </span>
              </div>
            )}
            <span
              aria-hidden="true"
              className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r border-b border-white/25 bg-[#0b0d13]"
            />
          </motion.div>
        )}

        {/* Elastic Visual Track */}
        <div
          className={`relative w-full overflow-hidden rounded-full bg-white/15 transition-all duration-150 ${
            hovered || scrubValue !== null ? 'h-2.5' : 'h-1.5'
          }`}
        >
          {torrentProgress > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-400/40"
              style={{ width: `${Math.min(100, Math.round(torrentProgress * 100))}%` }}
            />
          )}
          {bufferedPct > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-white/30"
              style={{ width: `${bufferedPct}%` }}
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-[var(--sc-accent)]"
            style={{ width: `${progressPct}%` }}
          />
          {effectiveDuration > 0 &&
            chapters
              .filter((c) => c.startSec > 0 && c.startSec < effectiveDuration)
              .map((c) => (
                <span
                  key={`ch-${c.startSec}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-black/75"
                  style={{ left: `${(c.startSec / effectiveDuration) * 100}%` }}
                />
              ))}
        </div>

        {/* Luminous Playhead Needle */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(245,158,11,0.9)] transition-all duration-150 ${
            hovered || scrubValue !== null ? 'h-4 w-1.5 opacity-100' : 'h-3 w-1 opacity-75'
          }`}
          style={{ left: `${progressPct}%` }}
        />

        {/* Accessible Range Input Overlay (Commit-on-release preserved) */}
        <input
          type="range"
          aria-label="Progresso do vídeo"
          aria-valuemin={0}
          aria-valuemax={effectiveDuration || 100}
          aria-valuenow={Math.floor(displayTime)}
          aria-valuetext={`${formatClock(displayTime)} de ${effectiveDuration > 0 ? formatClock(effectiveDuration) : 'ao vivo'}`}
          min={0}
          max={maxVal}
          step={1}
          value={Math.min(displayTime, maxVal)}
          onChange={(event) => onScrubChange(Number(event.target.value))}
          onPointerUp={onScrubCommit}
          onMouseUp={onScrubCommit}
          onTouchEnd={onScrubCommit}
          onKeyUp={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
              onScrubCommit()
            }
          }}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      <span className="sc-mono shrink-0 text-xs font-medium text-white/80">
        {effectiveDuration > 0 ? formatClock(effectiveDuration) : '--:--'}
        {finishDate && (
          <span
            title="Horário estimado de término no relógio local"
            className="ml-2 hidden text-[11px] text-white/55 sm:inline"
          >
            · Termina às{' '}
            <NumberFlow value={finishHours} format={{ minimumIntegerDigits: 2 }} />:
            <NumberFlow value={finishMinutes} format={{ minimumIntegerDigits: 2 }} />
          </span>
        )}
      </span>
    </div>
  )
}
