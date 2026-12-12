import {
  FastForward,
  Layers,
  ListVideo,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { motion } from 'motion/react'
import { SPRING_TACTILE } from '../../domain/motionPresets'

type CinemaDockProps = {
  isPaused: boolean
  muted: boolean
  volume: number
  playbackRate: number
  currentTime: number
  showSkipIntro: boolean
  hasNextEpisode: boolean
  hasShowSeasons: boolean
  alternativeSourcesCount: number
  episodesMenuOpen: boolean
  sourcesMenuOpen: boolean
  onTogglePlay: () => void
  onSeekBy: (delta: number) => void
  onToggleMute: () => void
  onVolumeChange: (nextVol: number) => void
  onCyclePlaybackRate: () => void
  onPlayNext?: () => void
  onToggleEpisodes: () => void
  onToggleSources: () => void
  onToggleTracks: () => void
  onToggleFullscreen: () => void
}

/** Maps 0–100% normal volume into 0–65 and 100–300% boost into 65–100. */
function volumeToSlider(vol: number): number {
  const clamped = Math.max(0, Math.min(3, vol))
  if (clamped <= 1) return Math.round(clamped * 65)
  return Math.round(65 + ((clamped - 1) / 2) * 35)
}

function sliderToVolume(sliderPct: number): number {
  const clamped = Math.max(0, Math.min(100, sliderPct))
  if (clamped <= 65) return Math.round((clamped / 65) * 20) / 20
  return Math.round((1 + ((clamped - 65) / 35) * 2) * 20) / 20
}

/** Floating "Cabine Savano" transport dock with tactile springs and live volume equalizer. */
export function CinemaDock({
  isPaused,
  muted,
  volume,
  playbackRate,
  currentTime,
  showSkipIntro,
  hasNextEpisode,
  hasShowSeasons,
  alternativeSourcesCount,
  episodesMenuOpen,
  sourcesMenuOpen,
  onTogglePlay,
  onSeekBy,
  onToggleMute,
  onVolumeChange,
  onCyclePlaybackRate,
  onPlayNext,
  onToggleEpisodes,
  onToggleSources,
  onToggleTracks,
  onToggleFullscreen,
}: CinemaDockProps) {
  const effectiveVol = muted ? 0 : volume
  const isBoosted = !muted && volume > 1
  const sliderPct = volumeToSlider(effectiveVol)
  const normalFillPct = Math.min(sliderPct, 65)
  const boostFillPct = Math.max(0, sliderPct - 65)

  return (
    <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-4">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          transition={SPRING_TACTILE}
          onClick={onTogglePlay}
          title={isPaused ? 'Retomar (Espaço)' : 'Pausar (Espaço)'}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-neutral-950 shadow-lg transition hover:bg-white/90 cursor-pointer"
        >
          {isPaused ? <Play className="ml-0.5 h-5 w-5 fill-current" /> : <Pause className="h-5 w-5" />}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9, rotate: -18 }}
          transition={SPRING_TACTILE}
          onClick={() => onSeekBy(-10)}
          title="Voltar 10s"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9, rotate: 18 }}
          transition={SPRING_TACTILE}
          onClick={() => onSeekBy(10)}
          title="Avançar 10s"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <RotateCw className="h-4 w-4" />
        </motion.button>

        {/* Dual-Zone Volume Slider (0–100% Normal + 100–300% Boost) */}
        <div className="ml-2 hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <div className="group/vol relative flex h-7 w-28 items-center">
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              {normalFillPct > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-white transition-all duration-75"
                  style={{ width: `${normalFillPct}%` }}
                />
              )}
              {boostFillPct > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 bg-[var(--sc-accent)] transition-all duration-75"
                  style={{ left: '65%', width: `${boostFillPct}%` }}
                />
              )}
            </div>
            {/* 100% Nominal Marker */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-white/40"
              style={{ left: '65%' }}
            />
            {/* Always-visible Volume Thumb */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full shadow transition-transform duration-100 group-hover/vol:scale-115 ${
                isBoosted ? 'bg-[var(--sc-accent)]' : 'bg-white'
              }`}
              style={{ left: `${sliderPct}%` }}
            />
            <input
              type="range"
              aria-label="Volume"
              aria-valuetext={muted ? '0%' : `${Math.round(volume * 100)}%`}
              min={0}
              max={100}
              step={1}
              value={sliderPct}
              onChange={(event) => onVolumeChange(sliderToVolume(Number(event.target.value)))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <span
            className={`sc-mono min-w-[3.1rem] text-[11px] font-semibold ${
              isBoosted ? 'text-[var(--sc-accent-text)]' : 'text-white/75'
            }`}
          >
            {muted ? '0%' : `${Math.round(volume * 100)}%`}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {showSkipIntro && currentTime < 240 && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_TACTILE}
            onClick={() => onSeekBy(85)}
            title="Pular abertura (+85s)"
            className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--sc-accent)]/60 bg-[var(--sc-accent)]/20 px-3 text-xs font-bold text-white hover:bg-[var(--sc-accent)]/35 cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5 text-[var(--sc-accent-text)]" />
            <span>Pular abertura</span>
          </motion.button>
        )}

        <button
          type="button"
          onClick={onCyclePlaybackRate}
          title="Velocidade de reprodução"
          className="sc-mono flex h-9 items-center justify-center rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
        >
          {playbackRate}x
        </button>

        {hasNextEpisode && onPlayNext && (
          <button
            type="button"
            onClick={onPlayNext}
            title="Próximo episódio"
            aria-label="Próximo episódio"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        )}

        {hasShowSeasons && (
          <button
            type="button"
            onClick={onToggleEpisodes}
            title="Episódios"
            aria-label="Episódios"
            className={`flex h-9 w-9 items-center justify-center rounded-full border text-white transition cursor-pointer ${
              episodesMenuOpen
                ? 'border-white bg-white/25'
                : 'border-white/15 bg-white/10 hover:bg-white/20'
            }`}
          >
            <ListVideo className="h-4 w-4" />
          </button>
        )}

        {alternativeSourcesCount > 1 && (
          <button
            type="button"
            onClick={onToggleSources}
            title="Trocar fonte de reprodução mantendo o ponto atual"
            aria-label="Trocar fonte"
            className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold text-white transition cursor-pointer ${
              sourcesMenuOpen
                ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)]/25'
                : 'border-white/15 bg-white/10 hover:bg-white/20'
            }`}
          >
            <Layers className="h-4 w-4 text-[var(--sc-accent-text)]" />
            <span className="hidden sm:inline">Fontes ({alternativeSourcesCount})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTracks}
          title="Idioma e legendas"
          aria-label="Idioma e legendas"
          className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 sm:px-3.5 cursor-pointer"
        >
          <Subtitles className="h-4 w-4" />
          <span className="hidden sm:inline">Idioma e legendas</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="Tela cheia (F)"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
