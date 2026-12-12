import { AnimatePresence, motion } from 'motion/react'
import { SPRING_CINEMATIC } from '../../domain/motionPresets'

type PauseIntermissionOverlayProps = {
  visible: boolean
  title: string
  year?: number | string | null
  overview?: string
  progressPct: number
}

/** Editorial "Cabine Savano" intermission screen shown after prolonged pause. */
export function PauseIntermissionOverlay({
  visible,
  title,
  year,
  overview,
  progressPct,
}: PauseIntermissionOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className="pointer-events-none absolute inset-0 z-10 flex items-center bg-gradient-to-r from-black/88 via-black/50 to-transparent p-8 sm:p-12"
        >
          <motion.div
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={SPRING_CINEMATIC}
            className="max-w-xl"
          >
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-6 rounded-full bg-[var(--sc-accent)]" />
              <p className="m-0 text-xs font-bold uppercase tracking-widest text-[var(--sc-accent-text)]">
                Intervalo · Você está assistindo a
              </p>
            </div>
            <h3 className="mt-2.5 mb-0 text-3xl font-black tracking-tight text-white sm:text-4xl">
              {title}
            </h3>
            {year && (
              <p className="sc-mono mt-2 mb-0 text-sm font-semibold text-white/70">
                {year}
              </p>
            )}
            {overview && (
              <p className="mt-3 mb-0 line-clamp-4 text-sm leading-relaxed text-white/80">
                {overview}
              </p>
            )}
            <div className="mt-5 flex items-center gap-3">
              <span className="inline-block rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                Pausado
              </span>
              {progressPct > 0 && (
                <span className="sc-mono text-xs text-white/60">
                  {Math.round(progressPct)}% concluído
                </span>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
