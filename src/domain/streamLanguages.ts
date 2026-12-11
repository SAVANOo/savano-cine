export type AddonLanguageProfile = 'pt-br' | 'en' | 'es' | 'multi'
export type StreamLanguageCategory = 'pt-br' | 'pt-sub' | 'en' | 'es' | 'other'
export type PreferredSourceLanguage = 'pt-br' | 'pt-any' | 'en' | 'es' | 'all'

const PT_EXPLICIT_RE =
  /🇧🇷|PT-?BR|PTBR|BRA[SZ]IL|PORTUGU[EÊ]S|DUBLADO|COMANDO|BLUDV|BRAZUCA|MICO-?LE|FENIX|FASTCINE|KING\s*CINE|KYDRA|BETOR|NACIONAL/i
const FOREIGN_DUB_HINT_RE =
  /🇷🇺|\bRUS\b|RUTRACKER|RUTOR|SUB\s*\(RUS|CASTELLANO|\bLATINO\b|🇪🇸|\bITA\b|\bFRA\b|\bGER\b/i

/** Extracts language and audio badges (with country flags) from a Stremio stream name/title. */
export function extractStreamLanguages(text: string): string[] {
  const badges: string[] = []
  const upper = text.toUpperCase()
  const hasForeignDub = FOREIGN_DUB_HINT_RE.test(text)
  const isDubladoPt = /DUBLADO/i.test(text) || (/\bDUB\b/i.test(text) && !hasForeignDub)

  const flagMap: Array<[boolean, string]> = [
    [/🇧🇷|PT-BR|PTBR|BRAZIL|BRASIL/i.test(upper), '🇧🇷 PT-BR'],
    [isDubladoPt, '🇧🇷 Dublado'],
    [/DUAL[\s_-]?AUDIO|\bDUAL\b/i.test(upper), '🔊 Dual Áudio'],
    [/LEGENDADO|\bLEG\b/i.test(upper), '💬 Legendado'],
    [/🇵🇹|PT-PT/i.test(upper), '🇵🇹 PT-PT'],
    [/🇺🇸|🇬🇧|\bENG\b|\bENGLISH\b/i.test(upper), '🇺🇸 ENG'],
    [/🇪🇸|\bSPA\b|\bESP\b|LATINO|CASTELLANO/i.test(upper), '🇪🇸 ESP'],
    [/🇷🇺|\bRUS\b|RUTRACKER|RUTOR/i.test(upper), '🇷🇺 RUS'],
    [/🇫🇷|\bFRE\b|\bFRA\b/i.test(upper), '🇫🇷 FRA'],
    [/🇯🇵|\bJPN\b|\bJAP\b/i.test(upper), '🇯🇵 JPN'],
    [/🇮🇹|\bITA\b/i.test(upper), '🇮🇹 ITA'],
    [/🇩🇪|\bGER\b|\bDEU\b/i.test(upper), '🇩🇪 GER'],
  ]
  for (const [matched, label] of flagMap) {
    if (matched && !badges.includes(label)) {
      badges.push(label)
    }
  }
  return badges.slice(0, 3)
}

/** Classifies a stream into a single primary language bucket for deterministic filtering & sorting. */
export function classifyStreamLanguage(input: {
  addonName?: string
  addonLanguage?: AddonLanguageProfile | string
  name?: string
  title?: string
}): StreamLanguageCategory {
  const text = `${input.addonName || ''} ${input.name || ''} ${input.title || ''}`
  const isLegOnly = /\b(?:LEGENDADO|LEG)\b/i.test(text) && !/DUBLADO|DUAL|\bDUB\b/i.test(text)
  const hasForeignDub = FOREIGN_DUB_HINT_RE.test(text)
  const hasPtAudio =
    /DUBLADO|🇧🇷/i.test(text) ||
    (/\bDUB\b/i.test(text) && !hasForeignDub) ||
    (PT_EXPLICIT_RE.test(text) && !isLegOnly && !hasForeignDub)

  if (hasPtAudio && !isLegOnly) return 'pt-br'
  if (isLegOnly) return 'pt-sub'
  if (input.addonLanguage === 'pt-br' && !hasForeignDub) return 'pt-br'
  if (input.addonLanguage === 'es' || /🇪🇸|CASTELLANO|\bLATINO\b|\bESP\b|\bSPA\b/i.test(text)) return 'es'
  if (/🇷🇺|\bRUS\b|RUTRACKER|RUTOR|🇮🇹|\bITA\b|🇫🇷|\bFRA\b|🇩🇪|\bGER\b/i.test(text)) return 'other'
  if (/🇺🇸|🇬🇧|\bENG\b|\bENGLISH\b/i.test(text) || input.addonLanguage === 'en') return 'en'
  if (input.addonLanguage === 'multi' || /\b(?:YTS|EZTV|1337X|RARBG|TORRENTGALAXY|TGX)\b/i.test(text)) return 'en'
  return 'other'
}

export function matchesPreferredSourceLanguage(
  category: StreamLanguageCategory,
  preferred: PreferredSourceLanguage,
): boolean {
  if (preferred === 'all') return true
  if (preferred === 'pt-br') return category === 'pt-br'
  if (preferred === 'pt-any') return category === 'pt-br' || category === 'pt-sub'
  if (preferred === 'en') return category === 'en'
  if (preferred === 'es') return category === 'es'
  return true
}

export type StreamSortMode = 'recommended' | 'seeds' | 'smallest' | 'largest'

/** Parses human-readable file size labels (e.g. "1.5 GB", "850 MB", "2,4 GiB") into bytes. */
export function parseSizeToBytes(sizeLabel?: string | null): number {
  if (!sizeLabel) return 0
  const match = String(sizeLabel).match(/([\d.,]+)\s*(tb|tib|gb|gib|mb|mib|kb|kib)/i)
  if (!match) return 0
  const val = Number.parseFloat(match[1].replace(',', '.'))
  if (!Number.isFinite(val) || val <= 0) return 0
  const unit = match[2].toLowerCase()
  if (unit.startsWith('t')) return Math.round(val * 1024 ** 4)
  if (unit.startsWith('g')) return Math.round(val * 1024 ** 3)
  if (unit.startsWith('m')) return Math.round(val * 1024 ** 2)
  if (unit.startsWith('k')) return Math.round(val * 1024)
  return 0
}

export function sortAddonStreams<T extends { seeders?: number | null; sizeLabel?: string | null }>(
  streams: T[],
  mode: StreamSortMode,
  scoreFn: (item: T) => number,
): T[] {
  const copy = [...streams]
  if (mode === 'seeds') {
    return copy.sort((a, b) => (b.seeders ?? -1) - (a.seeders ?? -1) || scoreFn(b) - scoreFn(a))
  }
  if (mode === 'smallest') {
    return copy.sort((a, b) => {
      const sa = parseSizeToBytes(a.sizeLabel) || Number.MAX_SAFE_INTEGER
      const sb = parseSizeToBytes(b.sizeLabel) || Number.MAX_SAFE_INTEGER
      return sa - sb || scoreFn(b) - scoreFn(a)
    })
  }
  if (mode === 'largest') {
    return copy.sort((a, b) => parseSizeToBytes(b.sizeLabel) - parseSizeToBytes(a.sizeLabel) || scoreFn(b) - scoreFn(a))
  }
  return copy.sort((a, b) => scoreFn(b) - scoreFn(a))
}
