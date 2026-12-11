export type EpgSlot = {
  title: string
  timeLabel: string
}

export type EpgNowNext = {
  now: EpgSlot | null
  next: EpgSlot | null
}

/** Extracts current ("No ar agora") and upcoming ("A seguir") TV program from Stremio meta videos or description. */
export function extractEpgNowNext(
  meta: {
    description?: string
    videos?: Array<{ title?: string; released?: string | null }>
  },
  nowMs = Date.now(),
): EpgNowNext {
  const videos = Array.isArray(meta.videos) ? meta.videos : []
  const timed = videos
    .map((v) => {
      const ts = v.released ? Date.parse(v.released) : Number.NaN
      return Number.isFinite(ts)
        ? { title: String(v.title || 'Programa'), ts }
        : null
    })
    .filter((v): v is { title: string; ts: number } => Boolean(v))
    .sort((a, b) => a.ts - b.ts)

  if (timed.length > 0) {
    let currentIdx = -1
    for (let i = 0; i < timed.length; i += 1) {
      if (timed[i].ts <= nowMs) currentIdx = i
      else break
    }
    const fmt = (ms: number) =>
      new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    const nowItem = currentIdx >= 0 ? timed[currentIdx] : null
    const nextItem = currentIdx + 1 < timed.length ? timed[currentIdx + 1] : null
    return {
      now: nowItem ? { title: nowItem.title, timeLabel: fmt(nowItem.ts) } : null,
      next: nextItem ? { title: nextItem.title, timeLabel: fmt(nextItem.ts) } : null,
    }
  }

  // Fallback: parse "HH:MM - Programa" lines in description
  const lines = String(meta.description || '').split(/\r?\n/)
  const parsedSlots: Array<{ title: string; minutes: number; timeLabel: string }> = []
  for (const line of lines) {
    const m = line.match(/(\d{1,2}):(\d{2})\s*[-–|]\s*(.+)$/)
    if (!m) continue
    const h = Number(m[1])
    const min = Number(m[2])
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      parsedSlots.push({
        title: m[3].trim(),
        minutes: h * 60 + min,
        timeLabel: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      })
    }
  }
  if (parsedSlots.length === 0) return { now: null, next: null }
  parsedSlots.sort((a, b) => a.minutes - b.minutes)
  const d = new Date(nowMs)
  const nowMinutes = d.getHours() * 60 + d.getMinutes()
  let idx = -1
  for (let i = 0; i < parsedSlots.length; i += 1) {
    if (parsedSlots[i].minutes <= nowMinutes) idx = i
    else break
  }
  const nowSlot = idx >= 0 ? parsedSlots[idx] : parsedSlots[0]
  const nextSlot = idx >= 0 && idx + 1 < parsedSlots.length ? parsedSlots[idx + 1] : parsedSlots[1] ?? null
  return {
    now: { title: nowSlot.title, timeLabel: nowSlot.timeLabel },
    next: nextSlot ? { title: nextSlot.title, timeLabel: nextSlot.timeLabel } : null,
  }
}
