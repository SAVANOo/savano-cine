/**
 * Savano Cine — Proprietay Spring & Easing Presets ("Cabine 35mm Savano").
 */
export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
}

export const SPRING_CINEMATIC = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 28,
  mass: 1,
}

export const SPRING_HEAVY = {
  type: 'spring' as const,
  stiffness: 170,
  damping: 22,
  mass: 1.2,
}

export const EASE_CINEMA = [0.22, 1, 0.36, 1] as const

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
}

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: SPRING_CINEMATIC,
  },
}
