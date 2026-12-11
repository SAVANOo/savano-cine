/**
 * Zero-dependency Web Audio API tactile sound synthesizer for "Cabine 35mm Savano".
 * Respects user mute preference (`savano-cine-sfx`) and `prefers-reduced-motion`.
 */
const SFX_STORAGE_KEY = 'savano-cine-sfx'

let sharedCtx: AudioContext | null = null

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    const stored = window.localStorage.getItem(SFX_STORAGE_KEY)
    return stored !== '0'
  } catch {
    return true
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage quota errors
  }
}

function getAudioContext(): AudioContext | null {
  if (!isSoundEnabled() || typeof window === 'undefined') return null
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!sharedCtx) sharedCtx = new AudioCtx()
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => undefined)
    }
    return sharedCtx
  } catch {
    return null
  }
}

/** Mechanical 35mm projector reel click. */
export function playReelTick(intensity = 0.6): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(540 + intensity * 260, now)
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.022)
    gain.gain.setValueAtTime(Math.min(0.14, 0.05 + intensity * 0.06), now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.026)
  } catch {
    // ignore headless/autoplay errors
  }
}

/** Ascending mechanical ratchet tick while holding the spin button. */
export function playChargeTick(progress01: number): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(280 + Math.min(1, Math.max(0, progress01)) * 560, now)
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.03)
    gain.gain.setValueAtTime(0.05 + progress01 * 0.05, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.034)
  } catch {
    // ignore
  }
}

/** Heavy mechanical lock + warm shimmer when the reel stops on a winner. */
export function playReelLock(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(190, now)
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.14)
    gain.gain.setValueAtTime(0.16, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.17)
  } catch {
    // ignore
  }
}

/** Soft directional whoosh for magnetic card swipe. */
export function playCardSwipe(liked: boolean): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(liked ? 320 : 280, now)
    osc.frequency.exponentialRampToValueAtTime(liked ? 620 : 140, now + 0.11)
    gain.gain.setValueAtTime(0.09, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.13)
  } catch {
    // ignore
  }
}

/** Crisp snap for 3D card/envelope flip. */
export function playCardFlip(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(420, now)
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.055)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.065)
  } catch {
    // ignore
  }
}

/** Low impact thud for 1v1 arena elimination. */
export function playArenaClash(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(150, now)
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.15)
    gain.gain.setValueAtTime(0.11, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.17)
  } catch {
    // ignore
  }
}

/** Warm 3-note cinema triad fanfare on winner/champion reveal. */
export function playFanfare(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [440, 554.37, 659.25] // A4 - C#5 - E5
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.065
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.08, start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.36)
    })
  } catch {
    // ignore
  }
}
