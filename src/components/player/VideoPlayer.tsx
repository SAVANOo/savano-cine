import { ArrowLeft, Copy, Download, FastForward, Layers, ListVideo, Maximize2, Minimize2, Moon, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Send, Settings, SkipForward, Smartphone, Subtitles, Users, Volume2, VolumeX, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlayableMedia } from '../../domain/uiHelpers'
import { findActiveCueText, parseWebVtt, type VttCue } from '../../domain/vttParser'
import { endFlow, startFlow, trackPlayerEvent } from '../../domain/telemetry'
import { LanguageFlagBadge } from '../ui/LanguageFlagBadge'
import { PlayerEpisodesDrawer } from './PlayerEpisodesDrawer'
import { PlayerTrackMenu } from './PlayerTrackMenu'
import { SavanoLoader } from '../ui/SavanoLoader'

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

function formatSpeedCompact(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s'
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
  return `${Math.round(bytesPerSec / 1024)} KB/s`
}

type VideoPlayerProps = {
  media: PlayableMedia
  profileId: string
  isAdmin?: boolean
  capabilities: { ffmpeg: boolean; transcoding?: boolean; ffprobe: boolean; vlc: boolean } | null
  onPlayNext?: (next: PlayableMedia) => void
  onClose: () => void
}

type StreamInfo = {
  duration?: number
  needsTranscode?: boolean
  audio: Array<{ index: number; language: string; title: string }>
  subtitles: Array<{ index: number; language: string; title: string }>
}

type TorrentLiveStats = {
  numPeers: number
  downloadSpeed: number
  progress: number
  downloadedBytes: number
  totalBytes: number
  cachedOnDisk: boolean
}

function shiftTextTrackCues(tracks: TextTrackList, appliedDelta: number) {
  for (let i = 0; i < tracks.length; i += 1) {
    const cues = tracks[i]?.cues
    if (!cues) continue
    for (let j = 0; j < cues.length; j += 1) {
      const cue = cues[j] as VTTCue
      const nextStart = Math.max(0, cue.startTime + appliedDelta)
      const nextEnd = Math.max(nextStart + 0.2, cue.endTime + appliedDelta)
      Object.assign(cue, { startTime: nextStart, endTime: nextEnd })
    }
  }
}

/** Netflix-style immersive player with auto-hiding overlays, paused screen, and Idioma | Legendas popover. */
export function VideoPlayer({ media, profileId, isAdmin = false, capabilities, onPlayNext, onClose }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const lastSavedPosition = useRef(0)
  const pendingPosition = useRef<number | null>(media.startPosition ?? null)
  const hideTimer = useRef<number | null>(null)
  const pauseOverlayTimer = useRef<number | null>(null)

  const initialTranscode = Boolean(media.needsTranscode && media.mediaId && capabilities?.transcoding !== false)
  const initialStart = Math.max(0, Math.floor(media.startPosition ?? 0))
  const [playbackUrl, setPlaybackUrl] = useState(() =>
    initialTranscode && media.mediaId
      ? `/api/media/${encodeURIComponent(media.mediaId)}/transcode?format=mp4${initialStart > 1 ? `&start=${initialStart}` : ''}`
      : media.url,
  )
  const [playbackError, setPlaybackError] = useState('')
  const [downloadToast, setDownloadToast] = useState('')
  const isOnlineStream =
    media.url.startsWith('/api/addons/torrent-stream') || /^https?:\/\//i.test(media.url)
  const [subtitleTracks, setSubtitleTracks] = useState<Array<{ label: string; url: string }>>(
    () => media.externalSubtitles ?? [],
  )
  const [streamInfo, setStreamInfo] = useState<StreamInfo | null>(null)
  const [audioStream, setAudioStream] = useState('')
  const [subtitleStream, setSubtitleStream] = useState('')
  const [selectedSubtitleUrl, setSelectedSubtitleUrl] = useState(() => {
    const ext = media.externalSubtitles ?? []
    const pt = ext.find((t) => /\b(pob|por|pt|pt-br|portugu)/i.test(t.label))
    return pt?.url ?? ''
  })
  const [subtitleOffsetSec, setSubtitleOffsetSec] = useState(0)
  const [subtitleSize, setSubtitleSize] = useState<'sm' | 'md' | 'lg'>('md')
  const [secondarySubtitleUrl, setSecondarySubtitleUrl] = useState('')
  const [dualSubLayout, setDualSubLayout] = useState<'native-larger' | 'study-larger'>(() => {
    try {
      const saved = localStorage.getItem('sc_dual_sub_layout')
      return saved === 'study-larger' ? 'study-larger' : 'native-larger'
    } catch {
      return 'native-larger'
    }
  })
  const [dualSubColor, setDualSubColor] = useState<'amber' | 'cyan' | 'white'>(() => {
    try {
      const saved = localStorage.getItem('sc_dual_sub_color')
      return saved === 'cyan' || saved === 'white' ? saved : 'amber'
    } catch {
      return 'amber'
    }
  })
  const [primaryCues, setPrimaryCues] = useState<VttCue[]>([])
  const [secondaryCues, setSecondaryCues] = useState<VttCue[]>([])

  useEffect(() => {
    if (!selectedSubtitleUrl) return
    let active = true
    fetch(selectedSubtitleUrl)
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (active) setPrimaryCues(text ? parseWebVtt(text) : [])
      })
      .catch(() => {
        if (active) setPrimaryCues([])
      })
    return () => {
      active = false
    }
  }, [selectedSubtitleUrl])

  useEffect(() => {
    if (!secondarySubtitleUrl) return
    let active = true
    fetch(secondarySubtitleUrl)
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (active) setSecondaryCues(text ? parseWebVtt(text) : [])
      })
      .catch(() => {
        if (active) setSecondaryCues([])
      })
    return () => {
      active = false
    }
  }, [secondarySubtitleUrl])
  const [loadingAddonSubs, setLoadingAddonSubs] = useState(false)
  const [addonSubsNotice, setAddonSubsNotice] = useState('')
  const [torrentStats, setTorrentStats] = useState<TorrentLiveStats | null>(null)
  const torrentStatsRef = useRef<TorrentLiveStats | null>(null)
  const torrentNeedsTranscodeRef = useRef(false)
  const pendingServerSeekRef = useRef<number | null>(null)
  const [scrubValue, setScrubValue] = useState<number | null>(null)
  const scrubValueRef = useRef<number | null>(null)
  const [sourcesLangFilter, setSourcesLangFilter] = useState<'all' | 'pt-br' | 'pt-sub' | 'en'>('all')
  const triedSourcesRef = useRef<Set<string>>(new Set())
  const httpTranscodedRef = useRef<Set<string>>(new Set())
  const [seekToast, setSeekToast] = useState<string>('')
  const lastTouchTapRef = useRef<{ at: number; x: number } | null>(null)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [trackMenuOpen, setTrackMenuOpen] = useState(false)
  const [sourcesMenuOpen, setSourcesMenuOpen] = useState(false)
  const [episodesMenuOpen, setEpisodesMenuOpen] = useState(false)
  const [hoveredEpisodeId, setHoveredEpisodeId] = useState<string | null>(null)
  const [selectedEpisodeSeason, setSelectedEpisodeSeason] = useState<number>(() => {
    for (const s of media.showSeasons ?? []) {
      if (s.episodes.some((ep) => ep.mediaId === media.mediaId)) return s.number
    }
    return media.showSeasons?.[0]?.number ?? 1
  })
  const [isPaused, setIsPaused] = useState(false)
  const [isLoadingMedia, setIsLoadingMedia] = useState(true)
  const [showPausedInfo, setShowPausedInfo] = useState(false)
  const [nextCountdown, setNextCountdown] = useState<number | null>(null)
  const initialDuration = media.duration && media.duration > 2 ? media.duration : 0
  const [currentTime, setCurrentTime] = useState(initialTranscode ? initialStart : 0)
  const [duration, setDuration] = useState(initialDuration)
  const [, setTranscodeOffset] = useState(initialTranscode ? initialStart : 0)
  const transcodeOffsetRef = useRef(initialTranscode ? initialStart : 0)
  const totalDurationRef = useRef(initialDuration)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const gainNodeRef = useRef<GainNode | null>(null)
  const lastKnownTimeRef = useRef(initialStart)
  const retriedTorrentInfoRef = useRef(false)
  const stallRecoveryTimerRef = useRef<number | null>(null)
  const playerLoadFlowRef = useRef<string | null>(null)
  const playbackOpenedAtRef = useRef<number>(0)
  const firstFrameTrackedRef = useRef(false)
  const bufferingStartedAtRef = useRef<number | null>(null)
  const seekStartedAtRef = useRef<{ at: number; from: number; to: number } | null>(null)
  const sourceSwitchCountRef = useRef(0)
  const prefsKey = `savano-cine-player-prefs:${profileId}`
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(prefsKey) || '{}')
      return typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 3 ? saved.volume : 1
    } catch {
      return 1
    }
  })
  const [muted, setMuted] = useState(false)
  const [nightMode, setNightMode] = useState(false)
  const compressorRef = useRef<DynamicsCompressorNode | null>(null)
  const [isMinimized, setIsMinimized] = useState(false)
  const preloadedNextRef = useRef<string>('')
  const [partyOpen, setPartyOpen] = useState(false)
  const [partyCode, setPartyCode] = useState('')
  const [partyJoinInput, setPartyJoinInput] = useState('')
  const [partyMessages, setPartyMessages] = useState<Array<{ id: string; sender: string; text: string }>>([])
  const [partyChatInput, setPartyChatInput] = useState('')
  const [remoteOpen, setRemoteOpen] = useState(false)
  const [remoteActive, setRemoteActive] = useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [autoSkipIntro, setAutoSkipIntro] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`savano-cine-auto-skip:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const autoSkippedRef = useRef(false)
  const [remoteSession] = useState(() => {
    try {
      const saved = localStorage.getItem('savano-cine-remote-session')
      if (saved && /^[A-Z0-9]{6}$/.test(saved)) return saved
      const created = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X')
      localStorage.setItem('savano-cine-remote-session', created)
      return created
    } catch {
      return Math.random().toString(36).slice(2, 8).toUpperCase()
    }
  })
  const [remoteQrUrl, setRemoteQrUrl] = useState('')
  const [remoteTargetUrl, setRemoteTargetUrl] = useState('')
  const [subtitleBg, setSubtitleBg] = useState<'none' | 'soft' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('sc_sub_bg')
      return saved === 'none' || saved === 'soft' ? saved : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(prefsKey) || '{}')
      return typeof saved.playbackRate === 'number' && [0.75, 1, 1.25, 1.5, 2].includes(saved.playbackRate)
        ? saved.playbackRate
        : 1
    } catch {
      return 1
    }
  })
  const [hoverPreview, setHoverPreview] = useState<{ seconds: number; percent: number; bucket: number; imgOk: boolean } | null>(null)
  const hoverTimerRef = useRef<number | null>(null)
  const [videoScale, setVideoScale] = useState<'contain' | 'cover' | 'fill'>(() => {
    try {
      const saved = localStorage.getItem(`savano-cine-scale:${profileId}`)
      return saved === 'cover' || saved === 'fill' ? saved : 'contain'
    } catch {
      return 'contain'
    }
  })
  const [showStatsOverlay, setShowStatsOverlay] = useState(false)
  const [showShortcutsModal, setShowShortcutsModal] = useState(false)
  const [fullscreenClock, setFullscreenClock] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`savano-cine-fs-clock:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [clockLabel, setClockLabel] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  )
  const [nowEpochMs, setNowEpochMs] = useState(() => Date.now())
  const [videoResolution, setVideoResolution] = useState({ w: 0, h: 0 })
  const [bufferedPct, setBufferedPct] = useState(0)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [tempSpeed2x, setTempSpeed2x] = useState(false)
  const tempSpeedActiveRef = useRef(false)
  const prevRateRef = useRef(1)
  const pendingSeekDeltaRef = useRef(0)
  const pendingSeekTimerRef = useRef<number | null>(null)
  const [droppedSubUrl, setDroppedSubUrl] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(prefsKey, JSON.stringify({ volume, playbackRate }))
    } catch {
      // ignore storage quota errors
    }
  }, [prefsKey, volume, playbackRate])

  useEffect(() => {
    try {
      localStorage.setItem(`savano-cine-scale:${profileId}`, videoScale)
    } catch {
      // ignore
    }
  }, [profileId, videoScale])

  useEffect(() => {
    const prevTitle = document.title
    document.title = `Savano Cine · ${media.title}`
    return () => {
      document.title = prevTitle
    }
  }, [media.title])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now()
      setNowEpochMs(now)
      if (fullscreenClock) {
        setClockLabel(new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
      }
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [fullscreenClock])

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return
      try {
        if (localStorage.getItem(`savano-cine-pause-blur:${profileId}`) === '1') {
          videoRef.current?.pause()
        }
      } catch {
        // ignore
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [profileId])

  const applyVolume = useCallback((nextVol: number, nextMuted: boolean) => {
    const video = videoRef.current
    if (!video) return
    const isSameOrigin = !/^https?:\/\//i.test(playbackUrl) || playbackUrl.startsWith(window.location.origin)
    if (nextVol > 1 && isSameOrigin && !gainNodeRef.current && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext()
        const source = ctx.createMediaElementSource(video)
        const gain = ctx.createGain()
        const compressor = ctx.createDynamicsCompressor()
        compressor.threshold.value = -4
        compressor.knee.value = 10
        compressor.ratio.value = 6
        compressor.attack.value = 0.003
        compressor.release.value = 0.15
        source.connect(gain)
        gain.connect(compressor)
        compressor.connect(ctx.destination)
        audioCtxRef.current = ctx
        gainNodeRef.current = gain
        compressorRef.current = compressor
      } catch {
        // Fallback to native volume if Web Audio is unavailable
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => undefined)
    }
    if (gainNodeRef.current) {
      video.volume = 1
      video.muted = nextMuted
      gainNodeRef.current.gain.value = nextMuted ? 0 : nextVol
    } else {
      video.volume = Math.max(0, Math.min(1, nextVol))
      video.muted = nextMuted
    }
  }, [playbackUrl])

  const scheduleHideControls = useCallback(() => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    setControlsVisible(true)
    hideTimer.current = window.setTimeout(() => {
      const anyMenuOpen =
        trackMenuOpen || moreMenuOpen || sourcesMenuOpen || episodesMenuOpen || partyOpen || remoteOpen
      if (!anyMenuOpen && videoRef.current && !videoRef.current.paused) {
        setControlsVisible(false)
      }
    }, 2800)
  }, [episodesMenuOpen, moreMenuOpen, partyOpen, remoteOpen, sourcesMenuOpen, trackMenuOpen])

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate
    }
  }, [playbackRate])

  useEffect(() => () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    if (pauseOverlayTimer.current) window.clearTimeout(pauseOverlayTimer.current)
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
    void audioCtxRef.current?.close().catch(() => undefined)
  }, [])

  useEffect(() => {
    triedSourcesRef.current.add(playbackUrl)
    const match = playbackUrl.match(/[?&]infoHash=([a-fA-F0-9]{40}|[A-Z2-7]{32})/i)
    if (!match) {
      torrentStatsRef.current = null
      return
    }
    const infoHash = match[1]
    const fileIdxMatch = playbackUrl.match(/[?&]fileIdx=(\d+)/)
    let active = true
    void fetch('/api/addons/torrent-prepare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        infoHash,
        fileIdx: fileIdxMatch ? Number(fileIdxMatch[1]) : null,
      }),
    }).catch(() => undefined)
    const poll = () => {
      fetch(`/api/addons/torrent-status?infoHash=${encodeURIComponent(infoHash)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const peersVal = typeof data?.numPeers === 'number' ? data.numPeers : typeof data?.peers === 'number' ? data.peers : null
          if (active && data && peersVal !== null) {
            const nextStats: TorrentLiveStats = {
              numPeers: peersVal,
              downloadSpeed: Number(data.downloadSpeed || 0),
              progress: Number(data.progress || 0),
              downloadedBytes: Number(data.downloadedBytes || 0),
              totalBytes: Number(data.totalBytes || 0),
              cachedOnDisk: Boolean(data.cachedOnDisk),
            }
            torrentStatsRef.current = nextStats
            setTorrentStats(nextStats)
          }
        })
        .catch(() => undefined)
    }
    poll()
    const timer = window.setInterval(poll, 2500)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [playbackUrl])

  const fetchAddonSubtitlesInPlayer = async () => {
    setLoadingAddonSubs(true)
    setAddonSubsNotice('')
    try {
      const epMatch = media.title.match(/T(\d+):E(\d+)/i)
      const baseQuery = (media.showTitle || media.title.replace(/\s*[—-]\s*T\d+:E\d+.*$/i, '').replace(/\s*\([^)]*\)\s*$/, '')).trim()
      const searchRes = await fetch(`/api/addons/search?q=${encodeURIComponent(baseQuery)}`)
      const searchData = await searchRes.json().catch(() => null)
      const metas = Array.isArray(searchData?.metas) ? searchData.metas : []
      const desiredType = epMatch || media.showTitle ? 'series' : 'movie'
      const match = metas.find((m: { type?: string }) => m.type === desiredType) ?? metas[0]
      if (!match?.id) {
        setAddonSubsNotice('Título não encontrado nos addons.')
        return
      }
      const targetId = epMatch ? `${match.id}:${Number(epMatch[1])}:${Number(epMatch[2])}` : match.id
      const subRes = await fetch(`/api/addons/subtitles?type=${encodeURIComponent(desiredType)}&id=${encodeURIComponent(targetId)}`)
      const subData = await subRes.json().catch(() => null)
      const found = Array.isArray(subData?.subtitles) ? subData.subtitles : []
      if (found.length === 0) {
        setAddonSubsNotice('Nenhuma legenda encontrada nos addons.')
        return
      }
      const mapped = found.slice(0, 30).map((s: { lang?: string; addonName?: string; url: string }) => ({
        label: `${String(s.lang || 'SUB').toUpperCase()} (${s.addonName || 'Addon'})`,
        url: `/api/addons/subtitle-proxy?url=${encodeURIComponent(s.url)}`,
      }))
      setSubtitleTracks((prev) => {
        const existing = new Set(prev.map((p) => p.url))
        return [...prev, ...mapped.filter((m: { url: string }) => !existing.has(m.url))]
      })
      const pt = mapped.find((m: { label: string }) => /\b(pob|por|pt|pt-br|portugu)/i.test(m.label)) ?? mapped[0]
      if (pt) {
        setSubtitleStream('')
        setSelectedSubtitleUrl(pt.url)
      }
      setAddonSubsNotice(`${mapped.length} legenda(s) carregada(s)!`)
    } catch {
      setAddonSubsNotice('Erro ao buscar legendas nos addons.')
    } finally {
      setLoadingAddonSubs(false)
    }
  }

  const adjustSubtitleOffset = (delta: number) => {
    const nextOffset = delta === 0 ? 0 : Math.round((subtitleOffsetSec + delta) * 10) / 10
    const appliedDelta = delta === 0 ? -subtitleOffsetSec : delta
    setSubtitleOffsetSec(nextOffset)
    const video = videoRef.current
    if (!video || appliedDelta === 0) return
    shiftTextTrackCues(video.textTracks, appliedDelta)
  }

  useEffect(() => {
    if (nextCountdown === null || !media.nextEpisode || !onPlayNext) return
    if (nextCountdown <= 0) {
      onPlayNext(media.nextEpisode)
      return
    }
    const timer = window.setTimeout(() => setNextCountdown((c) => (c !== null ? c - 1 : null)), 1000)
    return () => window.clearTimeout(timer)
  }, [media.nextEpisode, nextCountdown, onPlayNext])

  useEffect(() => {
    if (!media.mediaId || media.startPosition === 0) return
    fetch(`/api/progress?profileId=${encodeURIComponent(profileId)}&mediaId=${encodeURIComponent(media.mediaId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((progress) => {
        if (progress?.position && progress.position > 0 && videoRef.current && media.startPosition === undefined) {
          if (videoRef.current.readyState >= 1) {
            videoRef.current.currentTime = progress.position
          } else {
            pendingPosition.current = progress.position
          }
        }
      })
      .catch(() => undefined)
  }, [media.mediaId, media.startPosition, profileId])

  const saveProgress = useCallback((force = false) => {
    const video = videoRef.current
    if (!video) return
    const effectivePos = transcodeOffsetRef.current + video.currentTime
    const effectiveDur = totalDurationRef.current || (Number.isFinite(video.duration) ? video.duration : 0)
    if (!effectiveDur || Number.isNaN(effectiveDur)) return
    if (!force && Math.abs(effectivePos - lastSavedPosition.current) < 5 && effectivePos < effectiveDur - 2) return
    lastSavedPosition.current = effectivePos
    if (!media.mediaId) {
      void fetch('/api/addons/progress', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          mediaKey: media.url.slice(0, 240),
          title: media.title,
          poster: media.poster || undefined,
          positionSec: effectivePos,
          durationSec: effectiveDur,
        }),
      }).catch(() => undefined)
      return
    }
    void fetch('/api/progress', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId,
        mediaId: media.mediaId,
        position: effectivePos,
        duration: effectiveDur,
        watched: effectivePos >= effectiveDur * 0.9,
      }),
    })
  }, [media.mediaId, media.poster, media.title, media.url, profileId])

  useEffect(() => () => saveProgress(true), [saveProgress])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !playbackUrl.includes('.m3u8')) return
    let active = true
    let hlsInstance: { destroy: () => void } | null = null
    void import('hls.js').then(({ default: Hls }) => {
      if (!active || !Hls.isSupported()) return
      const hls = new Hls({
        maxBufferLength: 180,
        maxMaxBufferLength: 600,
        maxBufferSize: 512 * 1024 * 1024,
        backBufferLength: 120,
      })
      hlsInstance = hls
      hls.loadSource(playbackUrl)
      hls.attachMedia(video)
    })
    return () => {
      active = false
      hlsInstance?.destroy()
    }
  }, [playbackUrl])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  useEffect(() => {
    if (!media.subtitleUrl) return
    fetch(media.subtitleUrl)
      .then((response) => (response.ok ? response.json() : []))
      .then(setSubtitleTracks)
      .catch(() => setSubtitleTracks([]))
  }, [media.subtitleUrl])

  useEffect(() => {
    if (media.mediaId) {
      fetch(`/api/media/${encodeURIComponent(media.mediaId)}/streams`)
        .then((response) => (response.ok ? response.json() : null))
        .then((info: StreamInfo | null) => {
          setStreamInfo(info)
          if (info?.duration && info.duration > 0) {
            totalDurationRef.current = info.duration
            setDuration(info.duration)
          }
        })
        .catch(() => setStreamInfo(null))
      return
    }
    const match = media.url.match(/[?&]infoHash=([a-fA-F0-9]{40}|[A-Z2-7]{32})/i)
    if (!match) return
    const fileIdxMatch = media.url.match(/[?&]fileIdx=(\d+)/)
    const params = new URLSearchParams({ infoHash: match[1] })
    if (fileIdxMatch) params.set('fileIdx', fileIdxMatch[1])
    fetch(`/api/addons/torrent-info?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((info: StreamInfo | null) => {
        if (!info) return
        setStreamInfo(info)
        if (typeof info.needsTranscode === 'boolean') {
          torrentNeedsTranscodeRef.current = info.needsTranscode
        }
        if (info.duration && info.duration > 2 && totalDurationRef.current <= 2) {
          totalDurationRef.current = info.duration
          setDuration(info.duration)
        }
      })
      .catch(() => undefined)
  }, [media.mediaId, media.url])

  const buildTorrentTranscodeUrl = useCallback(
    (streamIdx: string, startSec: number) => {
      const base = media.url.split('?')[0]
      const search = new URLSearchParams(media.url.includes('?') ? media.url.split('?')[1] : '')
      if (streamIdx) search.set('audioStream', streamIdx)
      else search.delete('audioStream')
      if (startSec > 1) search.set('start', String(Math.floor(startSec)))
      else search.delete('start')
      return `${base}?${search.toString()}`
    },
    [media.url],
  )

  const buildHttpTranscodeSeekUrl = useCallback((currentUrl: string, startSec: number) => {
    const [base, query = ''] = currentUrl.split('?')
    const sp = new URLSearchParams(query)
    if (startSec > 1) sp.set('start', String(Math.floor(startSec)))
    else sp.delete('start')
    return `${base}?${sp.toString()}`
  }, [])

  const buildTranscodeUrl = useCallback(
    (streamIdx: string, startSec: number) => {
      if (!media.mediaId) return media.url
      const audioParam = streamIdx ? `&audioStream=${encodeURIComponent(streamIdx)}` : ''
      const startParam = startSec > 1 ? `&start=${Math.floor(startSec)}` : ''
      return `/api/media/${encodeURIComponent(media.mediaId)}/transcode?format=mp4${audioParam}${startParam}`
    },
    [media.mediaId, media.url],
  )

  const changeAudioStream = (value: string) => {
    setAudioStream(value)
    setPlaybackError('')
    const effectivePos = transcodeOffsetRef.current + (videoRef.current?.currentTime ?? 0)
    if (playbackUrl.includes('/api/addons/torrent-stream')) {
      const offset = Math.floor(effectivePos)
      transcodeOffsetRef.current = offset
      setTranscodeOffset(offset)
      setCurrentTime(effectivePos)
      pendingPosition.current = null
      setIsLoadingMedia(true)
      setPlaybackUrl(buildTorrentTranscodeUrl(value, offset))
      return
    }
    if (!value && !media.needsTranscode) {
      transcodeOffsetRef.current = 0
      setTranscodeOffset(0)
      pendingPosition.current = effectivePos
      setPlaybackUrl(media.url)
      return
    }
    if (!media.mediaId || !capabilities?.transcoding) return
    const offset = Math.floor(effectivePos)
    transcodeOffsetRef.current = offset
    setTranscodeOffset(offset)
    setCurrentTime(effectivePos)
    pendingPosition.current = null
    setPlaybackUrl(buildTranscodeUrl(value, offset))
  }

  useEffect(() => {
    firstFrameTrackedRef.current = false
    playbackOpenedAtRef.current = performance.now()
    if (playerLoadFlowRef.current) {
      endFlow(playerLoadFlowRef.current, 'abandoned', { reason: 'source_replaced' })
    }
    const isTorrent = playbackUrl.includes('/api/addons/torrent-stream')
    const flowId = startFlow('player_load', {
      title: media.title,
      isTorrent,
      sourceSwitchCount: sourceSwitchCountRef.current,
    })
    playerLoadFlowRef.current = flowId
    trackPlayerEvent('player_open', {
      targetId: media.title,
      meta: { isTorrent, playbackUrlKind: isTorrent ? 'torrent' : playbackUrl.includes('/transcode') ? 'transcode' : 'direct' },
    })
    return () => {
      if (!firstFrameTrackedRef.current && playerLoadFlowRef.current === flowId) {
        endFlow(flowId, 'abandoned', { reason: 'player_closed_before_frame' })
        playerLoadFlowRef.current = null
      }
    }
  }, [playbackUrl, media.title])

  const seekTo = (targetSeconds: number) => {
    const clamped = Math.max(0, totalDurationRef.current ? Math.min(targetSeconds, totalDurationRef.current) : targetSeconds)
    seekStartedAtRef.current = { at: performance.now(), from: currentTime, to: clamped }
    lastKnownTimeRef.current = clamped
    pendingPosition.current = null
    setCurrentTime(clamped)
    const video = videoRef.current
    if (!video) return

    const isTorrentStream = playbackUrl.includes('/api/addons/torrent-stream')
    const isHttpTranscode = playbackUrl.includes('/api/addons/http-transcode')
    const isLocalTranscode = playbackUrl.includes('/transcode') && Boolean(media.mediaId)
    const isServerStream =
      isLocalTranscode ||
      isHttpTranscode ||
      (isTorrentStream &&
        (torrentNeedsTranscodeRef.current ||
          playbackUrl.includes('audioStream=') ||
          playbackUrl.includes('start=') ||
          playbackUrl.includes('&t=') ||
          playbackUrl.includes('?t=') ||
          Boolean(media.needsTranscode)))

    if (isServerStream) {
      const rel = clamped - transcodeOffsetRef.current
      const isInBufferedWindow =
        rel >= 0 &&
        video.buffered.length > 0 &&
        rel >= video.buffered.start(0) &&
        rel <= video.buffered.end(video.buffered.length - 1)
      if (isInBufferedWindow) {
        video.currentTime = rel
      } else {
        const offset = Math.floor(clamped)
        pendingServerSeekRef.current = offset
        transcodeOffsetRef.current = offset
        setTranscodeOffset(offset)
        setIsLoadingMedia(true)
        if (isTorrentStream) {
          setPlaybackUrl(buildTorrentTranscodeUrl(audioStream, offset))
        } else if (isHttpTranscode) {
          setPlaybackUrl(buildHttpTranscodeSeekUrl(playbackUrl, offset))
        } else {
          setPlaybackUrl(buildTranscodeUrl(audioStream, offset))
        }
      }
      scheduleHideControls()
      return
    }

    const isDirectRemoteHttp = !playbackUrl.includes('.m3u8') && !media.mediaId && !isTorrentStream
    const lacksRangeSeek =
      video.seekable.length === 0 || (video.seekable.end(video.seekable.length - 1) < 2 && clamped > 5)
    if (isDirectRemoteHttp && lacksRangeSeek && capabilities?.ffmpeg !== false) {
      let rawUrl = playbackUrl
      let rawHeaders = ''
      if (playbackUrl.startsWith('/api/addons/http-proxy?')) {
        try {
          const sp = new URLSearchParams(playbackUrl.split('?')[1] || '')
          rawUrl = sp.get('url') || playbackUrl
          rawHeaders = sp.get('headers') || ''
        } catch {
          // keep playbackUrl
        }
      }
      const offset = Math.floor(clamped)
      const params = new URLSearchParams({ url: rawUrl })
      if (rawHeaders) params.set('headers', rawHeaders)
      if (offset > 1) params.set('start', String(offset))
      pendingServerSeekRef.current = offset
      transcodeOffsetRef.current = offset
      setTranscodeOffset(offset)
      setIsLoadingMedia(true)
      setPlaybackUrl(`/api/addons/http-transcode?${params.toString()}`)
      scheduleHideControls()
      return
    }

    video.currentTime = clamped
    scheduleHideControls()
  }

  const seekBy = (delta: number) => {
    const effectivePos = transcodeOffsetRef.current + (videoRef.current?.currentTime ?? 0)
    seekTo(effectivePos + delta)
  }

  const seekToRef = useRef(seekTo)
  const seekByRef = useRef(seekBy)
  useEffect(() => {
    seekToRef.current = seekTo
    seekByRef.current = seekBy
  })

  const switchPlaybackSource = useCallback((nextUrl: string) => {
    const currentVideoPos = transcodeOffsetRef.current + (videoRef.current?.currentTime ?? 0)
    const effectivePos = currentVideoPos > 1 ? currentVideoPos : lastKnownTimeRef.current
    sourceSwitchCountRef.current += 1
    lastKnownTimeRef.current = effectivePos
    trackPlayerEvent('player_source_switch', {
      targetId: media.title,
      meta: { switchCount: sourceSwitchCountRef.current, positionSec: Math.round(effectivePos) },
    })
    transcodeOffsetRef.current = 0
    setTranscodeOffset(0)
    pendingPosition.current = effectivePos > 1 ? effectivePos : null
    retriedTorrentInfoRef.current = false
    torrentStatsRef.current = null
    setTorrentStats(null)
    setPlaybackError('')
    setIsLoadingMedia(true)
    setPlaybackUrl(nextUrl)
    setSourcesMenuOpen(false)
  }, [media.title])

  const tryNextAlternativeSource = useCallback((reason: string): boolean => {
    const list = media.alternativeSources ?? []
    const next = list.find((src) => src.url && !triedSourcesRef.current.has(src.url))
    if (!next) return false
    triedSourcesRef.current.add(next.url)
    setSeekToast(reason)
    window.setTimeout(() => setSeekToast(''), 3200)
    switchPlaybackSource(next.url)
    return true
  }, [media.alternativeSources, switchPlaybackSource])

  useEffect(() => {
    if (!isLoadingMedia || playbackError || !playbackUrl.includes('/api/addons/torrent-')) return
    // Only auto-fallback when the initial load has zero peers; never swap sources mid-movie during a seek/reconnect
    if (lastKnownTimeRef.current > 5) return
    const timer = window.setTimeout(() => {
      const stats = torrentStatsRef.current
      if (!stats || (stats.numPeers === 0 && stats.downloadSpeed === 0)) {
        tryNextAlternativeSource('Fonte sem peers — tentando próxima...')
      }
    }, 18000)
    return () => window.clearTimeout(timer)
  }, [isLoadingMedia, playbackError, playbackUrl, tryNextAlternativeSource])

  const changeSubtitleStream = (value: string) => {
    setSubtitleStream(value)
    if (!value) {
      setSelectedSubtitleUrl('')
      return
    }
    if (!media.mediaId) return
    setSelectedSubtitleUrl(
      `/api/media/${encodeURIComponent(media.mediaId)}/subtitles/embedded/${encodeURIComponent(value)}`,
    )
  }

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play()
    else video.pause()
  }

  const toggleFullscreen = () => {
    const stage = videoRef.current?.parentElement
    if (!stage) return
    if (document.fullscreenElement) {
      try {
        ;(screen.orientation as { unlock?: () => void })?.unlock?.()
      } catch {
        // ignore
      }
      void document.exitFullscreen()
    } else {
      void stage
        .requestFullscreen?.()
        ?.then(() => {
          try {
            void (screen.orientation as { lock?: (mode: string) => Promise<void> })?.lock?.('landscape')?.catch(() => undefined)
          } catch {
            // ignore
          }
        })
        ?.catch(() => undefined)
    }
  }

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: media.title,
        artist: media.showTitle || 'Savano Cine',
        artwork: media.poster ? [{ src: media.poster, sizes: '512x512', type: 'image/png' }] : [],
      })
      navigator.mediaSession.setActionHandler('play', () => {
        void videoRef.current?.play().catch(() => undefined)
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        videoRef.current?.pause()
      })
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        seekByRef.current(-10)
      })
      navigator.mediaSession.setActionHandler('seekforward', () => {
        seekByRef.current(10)
      })
      if (media.nextEpisode && onPlayNext) {
        navigator.mediaSession.setActionHandler('nexttrack', () => {
          onPlayNext(media.nextEpisode!)
        })
      }
    } catch {
      // ignore unsupported MediaSession handlers
    }
    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null)
        navigator.mediaSession.setActionHandler('pause', null)
        navigator.mediaSession.setActionHandler('seekbackward', null)
        navigator.mediaSession.setActionHandler('seekforward', null)
        navigator.mediaSession.setActionHandler('nexttrack', null)
      } catch {
        // ignore
      }
    }
  }, [media.nextEpisode, media.poster, media.showTitle, media.title, onPlayNext])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (typeof navigator.mediaSession.setPositionState !== 'function') return
    if (!duration || duration <= 0 || !Number.isFinite(duration)) return
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate,
        position: Math.max(0, Math.min(currentTime, duration)),
      })
    } catch {
      // ignore invalid position state
    }
  }, [currentTime, duration, playbackRate])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) {
        return
      }
      if (event.key === ' ') {
        event.preventDefault()
        if (event.repeat) {
          if (!tempSpeedActiveRef.current) {
            tempSpeedActiveRef.current = true
            prevRateRef.current = playbackRate
            setTempSpeed2x(true)
            setPlaybackRate(2)
          }
          return
        }
        const video = videoRef.current
        if (!video) return
        if (video.paused) void video.play()
        else video.pause()
      } else if (event.key.toLowerCase() === 'k') {
        event.preventDefault()
        const video = videoRef.current
        if (!video) return
        if (video.paused) void video.play()
        else video.pause()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const step = event.key === 'ArrowRight' ? 10 : -10
        pendingSeekDeltaRef.current += step
        const total = pendingSeekDeltaRef.current
        setSeekToast(total > 0 ? `+${total}s »` : `« ${Math.abs(total)}s`)
        if (pendingSeekTimerRef.current) window.clearTimeout(pendingSeekTimerRef.current)
        pendingSeekTimerRef.current = window.setTimeout(() => {
          const delta = pendingSeekDeltaRef.current
          pendingSeekDeltaRef.current = 0
          if (delta !== 0) {
            seekByRef.current(delta)
          }
          window.setTimeout(() => setSeekToast(''), 500)
        }, 220)
        scheduleHideControls()
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        const stage = videoRef.current?.parentElement
        if (!stage) return
        if (document.fullscreenElement) void document.exitFullscreen()
        else void stage.requestFullscreen?.()
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault()
        setMuted((prev) => {
          const nextMuted = !prev
          applyVolume(volume, nextMuted)
          return nextMuted
        })
        scheduleHideControls()
      } else if (event.key.toLowerCase() === 'c') {
        event.preventDefault()
        setTrackMenuOpen((prev) => !prev)
        scheduleHideControls()
      } else if (event.key.toLowerCase() === 'd') {
        event.preventDefault()
        setShowStatsOverlay((prev) => !prev)
      } else if (event.key.toLowerCase() === 'z') {
        event.preventDefault()
        setVideoScale((prev) => (prev === 'contain' ? 'cover' : prev === 'cover' ? 'fill' : 'contain'))
      } else if (event.key === '?') {
        event.preventDefault()
        setShowShortcutsModal((prev) => !prev)
      } else if (event.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (showShortcutsModal) {
          setShowShortcutsModal(false)
        } else if (!document.fullscreenElement) {
          onClose()
        }
      } else if ((event.shiftKey && event.key.toLowerCase() === 'n' || event.key.toLowerCase() === 'n') && media.nextEpisode && onPlayNext) {
        event.preventDefault()
        onPlayNext(media.nextEpisode)
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const delta = event.key === 'ArrowUp' ? 0.1 : -0.1
        setVolume((prev) => {
          const nextVol = Math.max(0, Math.min(3, Math.round((prev + delta) * 100) / 100))
          const nextMuted = nextVol === 0
          setMuted(nextMuted)
          applyVolume(nextVol, nextMuted)
          return nextVol
        })
        scheduleHideControls()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ' && tempSpeedActiveRef.current) {
        tempSpeedActiveRef.current = false
        setTempSpeed2x(false)
        setPlaybackRate(prevRateRef.current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [applyVolume, contextMenu, media.nextEpisode, onClose, onPlayNext, playbackRate, scheduleHideControls, showShortcutsModal, volume])

  const syncMeasuredDuration = (video: HTMLVideoElement) => {
    if (playbackUrl.includes('/transcode')) return
    const isLiveTorrent = playbackUrl.includes('/api/addons/torrent-stream')
    let measured = Number.isFinite(video.duration) && video.duration > 2 ? video.duration : 0
    if (!measured && !isLiveTorrent && video.seekable && video.seekable.length > 0) {
      const end = video.seekable.end(video.seekable.length - 1)
      if (Number.isFinite(end) && end > 2) measured = end
    }
    if (measured > Math.max(2, totalDurationRef.current || 0)) {
      totalDurationRef.current = measured
      setDuration(measured)
    }
  }

  const effectiveDuration = duration > 2 && duration >= currentTime - 1 ? duration : 0

  // Preload next episode metadata/stream headers when reaching 85% progress
  useEffect(() => {
    const nextUrl = media.nextEpisode?.url
    if (!nextUrl || !effectiveDuration || currentTime / effectiveDuration < 0.85) return
    if (preloadedNextRef.current === nextUrl) return
    preloadedNextRef.current = nextUrl
    void fetch(nextUrl, { method: 'HEAD' }).catch(() => undefined)
  }, [currentTime, effectiveDuration, media.nextEpisode?.url])

  // Remote Control SSE listener + state push
  useEffect(() => {
    if (!remoteOpen) return
    let active = true
    const buildQr = async () => {
      let baseOrigin = window.location.origin
      if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') {
        try {
          const res = await fetch('/api/server/info')
          if (res.ok) {
            const info = (await res.json()) as { lanUrl?: string; tunnelUrl?: string }
            if (info.lanUrl) baseOrigin = info.lanUrl
            else if (info.tunnelUrl) baseOrigin = info.tunnelUrl
          }
        } catch {
          // fallback to current origin
        }
      }
      const url = `${baseOrigin}/?remote=${encodeURIComponent(remoteSession)}`
      if (active) setRemoteTargetUrl(url)
      const dataUrl = await QRCode.toDataURL(url, { width: 150, margin: 1 }).catch(() => '')
      if (active && dataUrl) setRemoteQrUrl(dataUrl)
    }
    void buildQr()
    return () => {
      active = false
    }
  }, [remoteOpen, remoteSession])

  useEffect(() => {
    const es = new EventSource(`/api/remote/${encodeURIComponent(remoteSession)}/events`)
    es.addEventListener('command', (ev) => {
      setRemoteActive(true)
      try {
        const cmd = JSON.parse((ev as MessageEvent).data || '{}')
        const video = videoRef.current
        if (!video) return
        if (cmd.action === 'togglePlay') {
          if (video.paused) void video.play().catch(() => undefined)
          else video.pause()
        } else if (cmd.action === 'seekBy' && typeof cmd.value === 'number') {
          seekByRef.current(cmd.value)
        } else if (cmd.action === 'seekTo' && typeof cmd.value === 'number') {
          seekToRef.current(cmd.value)
        } else if (cmd.action === 'toggleMute') {
          const nextMuted = !muted
          setMuted(nextMuted)
          applyVolume(volume, nextMuted)
        } else if (cmd.action === 'volumeDelta' && typeof cmd.value === 'number') {
          const nextVol = Math.max(0, Math.min(3, Math.round((volume + cmd.value) * 100) / 100))
          setVolume(nextVol)
          setMuted(nextVol === 0)
          applyVolume(nextVol, nextVol === 0)
        } else if (cmd.action === 'nextEpisode' && media.nextEpisode && onPlayNext) {
          onPlayNext(media.nextEpisode)
        } else if (cmd.action === 'close') {
          onClose()
        }
      } catch {
        // ignore malformed remote command
      }
    })
    return () => es.close()
  }, [applyVolume, media.nextEpisode, muted, onClose, onPlayNext, remoteSession, volume])

  useEffect(() => {
    if (!remoteOpen && !remoteActive) return
    const timer = window.setInterval(() => {
      void fetch(`/api/remote/${encodeURIComponent(remoteSession)}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: media.title,
          paused: isPaused,
          currentTime,
          duration: effectiveDuration,
        }),
      }).catch(() => undefined)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [currentTime, effectiveDuration, isPaused, media.title, remoteActive, remoteOpen, remoteSession])

  // Watch Party SSE listener
  useEffect(() => {
    if (!partyCode) return
    const es = new EventSource(`/api/party/${encodeURIComponent(partyCode)}/events`)
    es.addEventListener('sync', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data || '{}')
        const video = videoRef.current
        if (!video) return
        if (typeof data.positionSec === 'number' && Math.abs(video.currentTime - data.positionSec) > 2.5) {
          video.currentTime = data.positionSec
        }
        if (data.paused === true && !video.paused) video.pause()
        if (data.paused === false && video.paused) void video.play().catch(() => undefined)
      } catch {
        // ignore
      }
    })
    es.addEventListener('chat', (ev) => {
      try {
        const msg = JSON.parse((ev as MessageEvent).data || '{}')
        if (msg?.id) setPartyMessages((prev) => [...prev, msg].slice(-25))
      } catch {
        // ignore
      }
    })
    return () => es.close()
  }, [partyCode])

  return (
    <div
      className={
        isMinimized
          ? 'fixed right-4 bottom-4 z-50 w-80 overflow-hidden rounded-xl border border-[var(--sc-accent)]/60 bg-black shadow-2xl'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/95'
      }
      role="dialog"
      aria-modal={!isMinimized}
      aria-label={media.title}
      onMouseDown={(event) => {
        if (!isMinimized && event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
        onMouseMove={scheduleHideControls}
        onContextMenu={(event) => {
          event.preventDefault()
          setContextMenu({ x: Math.min(event.clientX, window.innerWidth - 220), y: Math.min(event.clientY, window.innerHeight - 190) })
        }}
        onWheel={(event) => {
          if (trackMenuOpen || episodesMenuOpen || sourcesMenuOpen) return
          const delta = event.deltaY < 0 ? 0.05 : -0.05
          setVolume((prev) => {
            const nextVol = Math.max(0, Math.min(3, Math.round((prev + delta) * 100) / 100))
            const nextMuted = nextVol === 0
            setMuted(nextMuted)
            applyVolume(nextVol, nextMuted)
            setSeekToast(`Volume ${Math.round(nextVol * 100)}%`)
            window.setTimeout(() => setSeekToast(''), 700)
            return nextVol
          })
        }}
        onDragOver={(event) => {
          event.preventDefault()
        }}
        onDrop={(event) => {
          event.preventDefault()
          const file = event.dataTransfer.files?.[0]
          if (!file || !/\.(srt|vtt)$/i.test(file.name)) return
          void file.text().then((raw) => {
            const cues = parseWebVtt(raw)
            if (cues.length === 0) return
            const vttLines = ['WEBVTT', '']
            for (const c of cues) {
              const fmt = (sec: number) => {
                const h = Math.floor(sec / 3600)
                const m = Math.floor((sec % 3600) / 60)
                const s = (sec % 60).toFixed(3).padStart(6, '0')
                return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s}`
              }
              vttLines.push(`${fmt(c.start)} --> ${fmt(c.end)}`, c.text, '')
            }
            const blob = new Blob([vttLines.join('\n')], { type: 'text/vtt' })
            const url = URL.createObjectURL(blob)
            setDroppedSubUrl(url)
            setSelectedSubtitleUrl(url)
            setPrimaryCues(cues)
            setSeekToast(`Legenda carregada: ${file.name}`)
            window.setTimeout(() => setSeekToast(''), 2000)
          })
        }}
      >
        <video
          ref={videoRef}
          className={`h-full w-full ${
            videoScale === 'cover' ? 'object-cover' : videoScale === 'fill' ? 'object-fill' : 'object-contain'
          } ${
            subtitleSize === 'sm'
              ? '[&::cue]:text-sm'
              : subtitleSize === 'lg'
                ? '[&::cue]:text-2xl'
                : '[&::cue]:text-lg'
          } ${
            subtitleBg === 'none'
              ? '[&::cue]:bg-transparent'
              : subtitleBg === 'soft'
                ? '[&::cue]:bg-black/45'
                : '[&::cue]:bg-black/80'
          }`}
          src={playbackUrl}
          autoPlay
          playsInline
          onClick={() => {
            if (trackMenuOpen) {
              setTrackMenuOpen(false)
              return
            }
            if (episodesMenuOpen) {
              setEpisodesMenuOpen(false)
              return
            }
            const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
            if (isTouch || !controlsVisible) {
              setControlsVisible((prev) => {
                const next = !prev
                if (next) scheduleHideControls()
                return next
              })
              return
            }
            togglePlay()
          }}
          onDoubleClick={toggleFullscreen}
          onTouchEnd={(event) => {
            const touch = event.changedTouches[0]
            if (!touch) return
            const now = Date.now()
            const prev = lastTouchTapRef.current
            if (prev && now - prev.at < 300 && Math.abs(touch.clientX - prev.x) < 80) {
              const width = event.currentTarget.clientWidth || window.innerWidth
              const ratio = touch.clientX / width
              if (ratio < 0.35) {
                seekBy(-10)
                setSeekToast('« 10s')
                window.setTimeout(() => setSeekToast(''), 700)
              } else if (ratio > 0.65) {
                seekBy(10)
                setSeekToast('10s »')
                window.setTimeout(() => setSeekToast(''), 700)
              }
              lastTouchTapRef.current = null
            } else {
              lastTouchTapRef.current = { at: now, x: touch.clientX }
            }
          }}
          onWaiting={() => {
            setIsLoadingMedia(true)
            if (bufferingStartedAtRef.current === null) {
              bufferingStartedAtRef.current = performance.now()
              trackPlayerEvent('player_buffering_start', {
                targetId: media.title,
                meta: { positionSec: Math.round(lastKnownTimeRef.current) },
              })
            }
            if (stallRecoveryTimerRef.current) window.clearTimeout(stallRecoveryTimerRef.current)
            if (playbackUrl.includes('/api/addons/torrent-stream') && lastKnownTimeRef.current > 5) {
              stallRecoveryTimerRef.current = window.setTimeout(() => {
                const video = videoRef.current
                if (!video || video.paused || video.readyState >= 3) return
                trackPlayerEvent('player_stall_recovery', {
                  targetId: media.title,
                  meta: { positionSec: Math.round(lastKnownTimeRef.current) },
                })
                setSeekToast('Reconectando stream...')
                window.setTimeout(() => setSeekToast(''), 2000)
                seekToRef.current(lastKnownTimeRef.current)
              }, 25000)
            }
          }}
          onCanPlay={() => {
            setIsLoadingMedia(false)
            pendingServerSeekRef.current = null
            if (stallRecoveryTimerRef.current) {
              window.clearTimeout(stallRecoveryTimerRef.current)
              stallRecoveryTimerRef.current = null
            }
            if (
              !retriedTorrentInfoRef.current &&
              playbackUrl.includes('/api/addons/torrent-stream') &&
              (!streamInfo || streamInfo.audio.length === 0)
            ) {
              retriedTorrentInfoRef.current = true
              const match = playbackUrl.match(/[?&]infoHash=([a-fA-F0-9]{40}|[A-Z2-7]{32})/i)
              if (match) {
                const fileIdxMatch = playbackUrl.match(/[?&]fileIdx=(\d+)/)
                const params = new URLSearchParams({ infoHash: match[1] })
                if (fileIdxMatch) params.set('fileIdx', fileIdxMatch[1])
                fetch(`/api/addons/torrent-info?${params.toString()}`)
                  .then((res) => (res.ok ? res.json() : null))
                  .then((info: StreamInfo | null) => {
                    if (info && info.audio.length > 0) setStreamInfo(info)
                  })
                  .catch(() => undefined)
              }
            }
          }}
          onPlaying={() => {
            setIsLoadingMedia(false)
            pendingServerSeekRef.current = null
            if (stallRecoveryTimerRef.current) {
              window.clearTimeout(stallRecoveryTimerRef.current)
              stallRecoveryTimerRef.current = null
            }
            if (!firstFrameTrackedRef.current) {
              firstFrameTrackedRef.current = true
              const ttffMs = Math.round(performance.now() - playbackOpenedAtRef.current)
              trackPlayerEvent('player_first_frame', {
                targetId: media.title,
                durationMs: ttffMs,
                meta: { isTorrent: playbackUrl.includes('/api/addons/torrent-stream') },
              })
              if (playerLoadFlowRef.current) {
                endFlow(playerLoadFlowRef.current, 'ok', { ttffMs })
                playerLoadFlowRef.current = null
              }
            }
            if (bufferingStartedAtRef.current !== null) {
              const bufferDurationMs = Math.round(performance.now() - bufferingStartedAtRef.current)
              bufferingStartedAtRef.current = null
              trackPlayerEvent('player_buffering_end', {
                targetId: media.title,
                durationMs: bufferDurationMs,
              })
            }
          }}
          onSeeked={() => {
            if (seekStartedAtRef.current) {
              const seekInfo = seekStartedAtRef.current
              seekStartedAtRef.current = null
              const seekDurationMs = Math.round(performance.now() - seekInfo.at)
              trackPlayerEvent('player_seek', {
                targetId: media.title,
                durationMs: seekDurationMs,
                meta: { fromSec: Math.round(seekInfo.from), toSec: Math.round(seekInfo.to) },
              })
            }
          }}
          onPlay={() => {
            setIsLoadingMedia(false)
            setIsPaused(false)
            setShowPausedInfo(false)
            if (pauseOverlayTimer.current) window.clearTimeout(pauseOverlayTimer.current)
            scheduleHideControls()
          }}
          onPause={() => {
            setIsPaused(true)
            setControlsVisible(true)
            saveProgress(true)
            if (pauseOverlayTimer.current) window.clearTimeout(pauseOverlayTimer.current)
            pauseOverlayTimer.current = window.setTimeout(() => setShowPausedInfo(true), 2200)
          }}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              if (videoRef.current.videoWidth === 0 && videoRef.current.videoHeight === 0) {
                trackPlayerEvent('player_error', {
                  targetId: media.title,
                  status: 'error',
                  meta: { reason: 'black_screen_no_video_track', positionSec: Math.round(lastKnownTimeRef.current) },
                })
                if (tryNextAlternativeSource('Vídeo sem imagem (codec incompatível) — tentando próxima...')) {
                  return
                }
              }
              videoRef.current.playbackRate = playbackRate
              setVideoResolution({ w: videoRef.current.videoWidth, h: videoRef.current.videoHeight })
              if (volume !== 1 || muted) {
                applyVolume(volume, muted)
              }
              syncMeasuredDuration(videoRef.current)
            }
            if (pendingPosition.current !== null && videoRef.current) {
              const isServerOffsetStream =
                playbackUrl.includes('/transcode') ||
                playbackUrl.includes('start=') ||
                playbackUrl.includes('&t=') ||
                playbackUrl.includes('?t=')
              if (!isServerOffsetStream) {
                videoRef.current.currentTime = pendingPosition.current
              }
              pendingPosition.current = null
              void videoRef.current.play().catch(() => undefined)
            }
          }}
          onDurationChange={() => {
            if (videoRef.current) {
              syncMeasuredDuration(videoRef.current)
            }
          }}
          onProgress={() => {
            const video = videoRef.current
            if (!video || !effectiveDuration || video.buffered.length === 0) return
            const end = video.buffered.end(video.buffered.length - 1)
            setBufferedPct(Math.min(100, Math.round((end / effectiveDuration) * 100)))
          }}
          onTimeUpdate={() => {
            if (videoRef.current) {
              if (videoRef.current.seeking) return
              if (pendingServerSeekRef.current !== null && videoRef.current.readyState < 2) return
              const eff = transcodeOffsetRef.current + videoRef.current.currentTime
              setCurrentTime(eff)
              if (eff > 1) lastKnownTimeRef.current = eff
              syncMeasuredDuration(videoRef.current)
              if (
                autoSkipIntro &&
                !autoSkippedRef.current &&
                (media.showTitle || media.showSeasons || /T\d+:E\d+/i.test(media.title)) &&
                eff >= 5 &&
                eff < 20
              ) {
                autoSkippedRef.current = true
                seekBy(85)
                setSeekToast('Abertura pulada (+85s)')
                window.setTimeout(() => setSeekToast(''), 2500)
              }
            }
            saveProgress()
          }}
          onEnded={() => {
            saveProgress()
            if (media.nextEpisode && onPlayNext) {
              setNextCountdown(5)
            }
          }}
          onError={() => {
            trackPlayerEvent('player_error', {
              targetId: media.title,
              status: 'error',
              meta: { positionSec: Math.round(lastKnownTimeRef.current) },
            })
            if (playerLoadFlowRef.current) {
              endFlow(playerLoadFlowRef.current, 'error', { reason: 'video_error' })
              playerLoadFlowRef.current = null
            }
            if (!playbackUrl.includes('/transcode') && media.mediaId && capabilities?.transcoding !== false) {
              const offset = Math.floor(transcodeOffsetRef.current + (videoRef.current?.currentTime ?? 0))
              transcodeOffsetRef.current = offset
              setTranscodeOffset(offset)
              setPlaybackUrl(buildTranscodeUrl(audioStream, offset))
              return
            }
            if (
              !media.mediaId &&
              !playbackUrl.includes('/api/addons/torrent-') &&
              !playbackUrl.includes('/api/addons/http-transcode') &&
              !httpTranscodedRef.current.has(playbackUrl) &&
              capabilities?.ffmpeg !== false
            ) {
              httpTranscodedRef.current.add(playbackUrl)
              let rawUrl = playbackUrl
              let rawHeaders = ''
              if (playbackUrl.startsWith('/api/addons/http-proxy?')) {
                try {
                  const sp = new URLSearchParams(playbackUrl.split('?')[1] || '')
                  rawUrl = sp.get('url') || playbackUrl
                  rawHeaders = sp.get('headers') || ''
                } catch {
                  // keep playbackUrl
                }
              }
              const params = new URLSearchParams({ url: rawUrl })
              if (rawHeaders) params.set('headers', rawHeaders)
              setSeekToast('Codec incompatível — tentando transcode...')
              window.setTimeout(() => setSeekToast(''), 3200)
              switchPlaybackSource(`/api/addons/http-transcode?${params.toString()}`)
              return
            }
            if (tryNextAlternativeSource('Fonte falhou — tentando próxima...')) {
              return
            }
            setIsLoadingMedia(false)
            setPlaybackError('Não foi possível reproduzir este arquivo no navegador. Verifique se a fonte está online ou tente outra fonte.')
          }}
        >
        </video>

        {(selectedSubtitleUrl || secondarySubtitleUrl) && (() => {
          const syncTime = currentTime + subtitleOffsetSec
          const primaryText = selectedSubtitleUrl ? findActiveCueText(primaryCues, syncTime) : ''
          const studyText = findActiveCueText(secondaryCues, syncTime)
          if (!primaryText && !studyText) return null
          const studyColorClass =
            dualSubColor === 'cyan'
              ? 'text-cyan-200'
              : dualSubColor === 'white'
                ? 'text-white/90'
                : 'text-amber-200'
          const largerSizeClass =
            subtitleSize === 'lg'
              ? 'text-xl sm:text-3xl'
              : subtitleSize === 'sm'
                ? 'text-base sm:text-lg'
                : 'text-lg sm:text-2xl'
          const smallerSizeClass =
            subtitleSize === 'lg'
              ? 'text-sm sm:text-lg'
              : subtitleSize === 'sm'
                ? 'text-xs sm:text-sm'
                : 'text-xs sm:text-base'
          return (
            <div
              aria-live="off"
              className={`pointer-events-none absolute inset-x-4 z-30 flex transform-gpu flex-col items-center gap-1.5 text-center transition-[bottom] duration-200 ${
                controlsVisible || isPaused ? 'bottom-28' : 'bottom-8'
              }`}
            >
              {dualSubLayout === 'native-larger' ? (
                <>
                  {studyText && (
                    <span
                      className={`max-w-3xl whitespace-pre-line rounded bg-black/65 px-3 py-1 font-medium drop-shadow ${smallerSizeClass} ${studyColorClass}`}
                    >
                      {studyText}
                    </span>
                  )}
                  {primaryText && (
                    <span
                      className={`max-w-3xl whitespace-pre-line rounded bg-black/75 px-3.5 py-1 font-bold text-white drop-shadow ${largerSizeClass}`}
                    >
                      {primaryText}
                    </span>
                  )}
                </>
              ) : (
                <>
                  {primaryText && (
                    <span
                      className={`max-w-3xl whitespace-pre-line rounded bg-black/65 px-3 py-1 font-medium text-white/90 drop-shadow ${smallerSizeClass}`}
                    >
                      {primaryText}
                    </span>
                  )}
                  {studyText && (
                    <span
                      className={`max-w-3xl whitespace-pre-line rounded bg-black/75 px-3.5 py-1 font-bold drop-shadow ${largerSizeClass} ${studyColorClass}`}
                    >
                      {studyText}
                    </span>
                  )}
                </>
              )}
            </div>
          )
        })()}

        {isLoadingMedia && !playbackError && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/55 backdrop-blur-xs">
            <SavanoLoader
              label={
                playbackUrl.includes('/api/addons/torrent-')
                  ? !torrentStats
                    ? 'Conectando aos peers do torrent...'
                    : torrentStats.numPeers === 0
                      ? 'Buscando peers disponíveis (0 peers)...'
                      : `Baixando buffer · ${torrentStats.numPeers} peer(s) · ${Math.round(torrentStats.downloadSpeed / 1024)} KB/s`
                  : playbackUrl.includes('/api/addons/http-transcode')
                    ? 'Transcodificando vídeo para o navegador...'
                    : playbackUrl.includes('/api/addons/http-proxy')
                      ? 'Conectando via proxy seguro...'
                      : 'Preparando reprodução...'
              }
            />
            {media.alternativeSources && media.alternativeSources.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (!tryNextAlternativeSource('Trocando para próxima fonte...')) {
                    setSourcesMenuOpen(true)
                  }
                }}
                className="pointer-events-auto rounded-full border border-white/25 bg-black/70 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-[var(--sc-accent)] hover:bg-black/90 cursor-pointer"
              >
                Trocar fonte agora ({media.alternativeSources.length} opções)
              </button>
            )}
          </div>
        )}

        {seekToast && (
          <div className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/75 px-5 py-2 text-sm font-bold text-white backdrop-blur-md">
            {seekToast}
          </div>
        )}

        {playbackError && (
          <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-6 text-center">
            <div className="max-w-md rounded-[var(--sc-radius-lg)] border border-red-500/40 bg-[#14151e] p-6 shadow-2xl">
              <p className="m-0 text-sm font-semibold text-white">Falha na reprodução</p>
              <p className="mt-2 mb-4 text-xs text-[var(--sc-text-secondary)]">{playbackError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {media.alternativeSources && media.alternativeSources.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      triedSourcesRef.current.clear()
                      triedSourcesRef.current.add(playbackUrl)
                      if (!tryNextAlternativeSource('Tentando outra fonte...')) {
                        setSourcesMenuOpen(true)
                      }
                    }}
                    className="rounded-full bg-[var(--sc-accent)] px-4 py-2 text-xs font-bold text-black hover:opacity-90 cursor-pointer"
                  >
                    Tentar outra fonte
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90 cursor-pointer"
                >
                  Voltar ao catálogo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Top Bar Overlay */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent p-5 transition-opacity duration-200 ${
            controlsVisible || isPaused ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="pointer-events-auto flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-white/20"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <p className="m-0 text-[10px] font-bold uppercase tracking-widest text-[var(--sc-accent)]">
                Reproduzindo
              </p>
              <h2 className="m-0 text-base font-bold text-white sm:text-lg">{media.title}</h2>
              {torrentStats && playbackUrl.includes('infoHash=') && (
                <p className="mt-0.5 mb-0 text-[11px] font-medium text-emerald-300 sc-tabular">
                  {torrentStats.cachedOnDisk ? 'Em cache no disco · ' : 'Cache · '}
                  {torrentStats.numPeers} peer(s) · {formatSpeedCompact(torrentStats.downloadSpeed)} ·{' '}
                  {Math.round(torrentStats.progress * 100)}%
                  {torrentStats.downloadedBytes > 0 ? ` (${formatBytesCompact(torrentStats.downloadedBytes)})` : ''}
                </p>
              )}
              {downloadToast && (
                <p className="mt-0.5 mb-0 text-[11px] font-medium text-emerald-300">{downloadToast}</p>
              )}
            </div>
          </div>

          <div className="pointer-events-auto relative flex items-center gap-2">
            {!isMinimized && (
              <button
                type="button"
                onClick={() => {
                  setPartyOpen(false)
                  setRemoteOpen(false)
                  setMoreMenuOpen((v) => !v)
                }}
                title="Opções do player"
                aria-label="Opções do player"
                className={`flex h-10 w-10 items-center justify-center rounded-full border text-white backdrop-blur-md cursor-pointer ${
                  moreMenuOpen || partyCode || nightMode
                    ? 'border-[var(--sc-accent)]/70 bg-black/75'
                    : 'border-white/15 bg-black/50 hover:bg-white/20'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMinimized((v) => !v)}
              title={isMinimized ? 'Expandir player' : 'Minimizar para miniplayer'}
              aria-label={isMinimized ? 'Expandir player' : 'Minimizar player'}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
            >
              {isMinimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            </button>
            {moreMenuOpen && !isMinimized && (
              <div className="absolute top-12 right-12 z-40 flex w-60 flex-col gap-1 rounded-[var(--sc-radius-lg)] border border-white/15 bg-[#12141d]/95 p-2 text-xs text-white shadow-2xl backdrop-blur-xl">
                <button
                  type="button"
                  title="Assistir sincronizado com outra pessoa em outra tela"
                  onClick={() => {
                    setMoreMenuOpen(false)
                    setRemoteOpen(false)
                    setPartyOpen((v) => !v)
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>{partyCode ? `Assistir Junto (${partyCode})` : 'Assistir Junto'}</span>
                  </span>
                </button>
                <button
                  type="button"
                  title="Usar o celular como controle remoto via código"
                  onClick={() => {
                    setMoreMenuOpen(false)
                    setPartyOpen(false)
                    setRemoteOpen((v) => !v)
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Controle no Celular ({remoteSession})</span>
                  </span>
                </button>
                <button
                  type="button"
                  title="Comprime picos de som (explosões) e realça diálogos baixos"
                  onClick={() => {
                    const nextNight = !nightMode
                    setNightMode(nextNight)
                    if (compressorRef.current) {
                      compressorRef.current.threshold.value = nextNight ? -32 : -18
                      compressorRef.current.ratio.value = nextNight ? 10 : 4
                    }
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Moon className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Modo Noite</span>
                  </span>
                  <span className={`text-[10px] font-bold ${nightMode ? 'text-emerald-400' : 'text-white/50'}`}>
                    {nightMode ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  title="Pula automaticamente introduções de séries quando disponíveis"
                  onClick={() => {
                    const next = !autoSkipIntro
                    setAutoSkipIntro(next)
                    try {
                      localStorage.setItem(`savano-cine-auto-skip:${profileId}`, next ? '1' : '0')
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FastForward className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Auto-Pular Abertura</span>
                  </span>
                  <span className={`text-[10px] font-bold ${autoSkipIntro ? 'text-emerald-400' : 'text-white/50'}`}>
                    {autoSkipIntro ? 'ON' : 'OFF'}
                  </span>
                </button>
                {/^https?:\/\//i.test(media.url) && (
                  <a
                    href={`vlc://${media.url}`}
                    title="Abrir este stream diretamente no VLC Media Player"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-white hover:bg-white/10"
                  >
                    <Play className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Abrir no VLC</span>
                  </a>
                )}
                {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                  <button
                    type="button"
                    title="Fixar vídeo em janela flutuante"
                    onClick={() => {
                      setMoreMenuOpen(false)
                      const video = videoRef.current
                      if (!video) return
                      if (document.pictureInPictureElement) {
                        void document.exitPictureInPicture().catch(() => undefined)
                      } else {
                        void video.requestPictureInPicture().catch(() => undefined)
                      }
                    }}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                  >
                    <PictureInPicture2 className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Picture-in-Picture</span>
                  </button>
                )}
                {isOnlineStream && (
                  <a
                    href={media.url}
                    download={`${media.title || 'video'}.mp4`}
                    title="Baixar o arquivo de vídeo para este dispositivo"
                    target={media.url.startsWith('http') ? '_blank' : undefined}
                    rel={media.url.startsWith('http') ? 'noreferrer' : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-white hover:bg-white/10"
                  >
                    <Download className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Baixar arquivo</span>
                  </a>
                )}
                {isAdmin && isOnlineStream && (
                  <button
                    type="button"
                    title="Salvar este título permanentemente no acervo do servidor"
                    onClick={async () => {
                      setMoreMenuOpen(false)
                      try {
                        const isTorrent = media.url.startsWith('/api/addons/torrent-stream')
                        if (isTorrent) {
                          const qs = media.url.split('?')[1] || ''
                          const infoHash = new URLSearchParams(qs).get('infoHash') || ''
                          if (!infoHash) return
                          setDownloadToast('Enviando para downloads...')
                          const res = await fetch('/api/addons/download-local', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ infoHash, title: media.title }),
                          })
                          const data = await res.json().catch(() => null)
                          setDownloadToast(
                            res.ok
                              ? data?.status === 'qbittorrent'
                                ? 'Enviado para o qBittorrent!'
                                : 'Download salvo na fila!'
                              : data?.error || 'Falha ao iniciar download.',
                          )
                        } else {
                          setDownloadToast('Adicionando à fila de download...')
                          const res = await fetch('/api/addons/download-local', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ url: media.url, title: media.title }),
                          })
                          const data = await res.json().catch(() => null)
                          setDownloadToast(res.ok ? 'Download iniciado no servidor!' : data?.error || 'Falha ao baixar.')
                        }
                      } catch {
                        setDownloadToast('Falha ao conectar com a API de downloads.')
                      }
                    }}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-white/10 cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-[var(--sc-accent)]" />
                    <span>Baixar pro Acervo</span>
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (episodesMenuOpen) {
                  setEpisodesMenuOpen(false)
                } else if (trackMenuOpen) {
                  setTrackMenuOpen(false)
                } else if (showPausedInfo) {
                  setShowPausedInfo(false)
                } else {
                  setControlsVisible(false)
                }
              }}
              aria-label="Ocultar informações do player"
              title="Ocultar informações do player"
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Custom Netflix-style Control Bar */}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-6 pt-10 pb-5 transition-opacity duration-200 ${
            controlsVisible || isPaused || trackMenuOpen ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Scrubber Timeline */}
          <div className="pointer-events-auto flex items-center gap-3">
            <span className="w-12 text-right text-xs font-medium tabular-nums text-white/85">
              {formatClock(currentTime)}
            </span>
            <div
              className="relative flex flex-1 items-center"
              onMouseMove={(event) => {
                if (!duration || duration <= 0) return
                const rect = event.currentTarget.getBoundingClientRect()
                const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
                const seconds = Math.round(ratio * duration)
                const bucket = Math.floor(seconds / 5) * 5
                const percent = Math.max(6, Math.min(94, ratio * 100))
                if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
                setHoverPreview((prev) => ({
                  seconds,
                  percent,
                  bucket: prev?.bucket ?? bucket,
                  imgOk: prev?.imgOk ?? true,
                }))
                hoverTimerRef.current = window.setTimeout(() => {
                  setHoverPreview((prev) => (prev ? { ...prev, bucket, imgOk: true } : null))
                }, 110)
              }}
              onMouseLeave={() => {
                if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
                setHoverPreview(null)
              }}
            >
              {hoverPreview && (
                <div
                  className="pointer-events-none absolute bottom-6 z-30 flex -translate-x-1/2 flex-col items-center gap-1 rounded-lg border border-white/20 bg-black/90 p-1.5 shadow-2xl"
                  style={{ left: `${hoverPreview.percent}%` }}
                >
                  {media.mediaId && hoverPreview.imgOk && (
                    <img
                      src={`/api/media/${encodeURIComponent(media.mediaId)}/thumbnail?t=${hoverPreview.bucket}`}
                      alt=""
                      className="h-20 w-36 rounded object-cover"
                      onError={() => setHoverPreview((prev) => (prev ? { ...prev, imgOk: false } : null))}
                    />
                  )}
                  <span className="text-[11px] font-semibold tabular-nums text-white">
                    {formatClock(hoverPreview.seconds)}
                  </span>
                </div>
              )}
              <div className="relative flex-1 flex items-center">
                {torrentStats && torrentStats.progress > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-emerald-400/35"
                    style={{ width: `${Math.min(100, Math.round(torrentStats.progress * 100))}%` }}
                  />
                )}
                {bufferedPct > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-white/30"
                    style={{ width: `${bufferedPct}%` }}
                  />
                )}
                <input
                  type="range"
                  aria-label="Progresso do vídeo"
                  aria-valuemin={0}
                  aria-valuemax={effectiveDuration || 100}
                  aria-valuenow={Math.floor(scrubValue ?? currentTime)}
                  aria-valuetext={`${formatClock(scrubValue ?? currentTime)} de ${effectiveDuration > 0 ? formatClock(effectiveDuration) : 'ao vivo'}`}
                  min={0}
                  max={effectiveDuration || Math.max(currentTime + 60, 100)}
                  step={1}
                  value={Math.min(scrubValue ?? currentTime, effectiveDuration || Math.max(currentTime + 60, 100))}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    scrubValueRef.current = next
                    setScrubValue(next)
                  }}
                  onPointerUp={() => {
                    const val = scrubValueRef.current
                    if (val !== null) {
                      scrubValueRef.current = null
                      setScrubValue(null)
                      seekTo(val)
                    }
                  }}
                  onMouseUp={() => {
                    const val = scrubValueRef.current
                    if (val !== null) {
                      scrubValueRef.current = null
                      setScrubValue(null)
                      seekTo(val)
                    }
                  }}
                  onTouchEnd={() => {
                    const val = scrubValueRef.current
                    if (val !== null) {
                      scrubValueRef.current = null
                      setScrubValue(null)
                      seekTo(val)
                    }
                  }}
                  onKeyUp={(e) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                      const val = scrubValueRef.current
                      if (val !== null) {
                        scrubValueRef.current = null
                        setScrubValue(null)
                        seekTo(val)
                      }
                    }
                  }}
                  className="relative z-10 h-1.5 w-full accent-[var(--sc-accent)]"
                />
              </div>
            </div>
            <span className="sc-tabular shrink-0 text-xs font-medium text-white/75">
              {effectiveDuration > 0 ? formatClock(effectiveDuration) : '--:--'}
              {effectiveDuration > currentTime && (
                <span className="ml-2 hidden text-[11px] text-white/50 sm:inline">
                  · Termina às{' '}
                  {new Date(nowEpochMs + ((effectiveDuration - currentTime) / playbackRate) * 1000).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-4">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                title={isPaused ? 'Retomar (Espaço)' : 'Pausar (Espaço)'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-neutral-950 transition hover:bg-white/90"
              >
                {isPaused ? <Play className="ml-0.5 h-5 w-5 fill-current" /> : <Pause className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => seekBy(-10)}
                title="Voltar 10s"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                title="Avançar 10s"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCw className="h-4 w-4" />
              </button>

              <div className="ml-2 hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !muted
                    setMuted(nextMuted)
                    applyVolume(volume, nextMuted)
                  }}
                  title={muted ? 'Ativar som' : 'Silenciar'}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
                >
                  {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  aria-label="Volume"
                  min={0}
                  max={3}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(event) => {
                    const nextVol = Number(event.target.value)
                    setVolume(nextVol)
                    const nextMuted = nextVol === 0
                    setMuted(nextMuted)
                    applyVolume(nextVol, nextMuted)
                  }}
                  className="h-1 w-24 accent-white"
                />
                <span
                  className={`min-w-[3.1rem] text-[11px] font-semibold tabular-nums ${
                    !muted && volume > 1 ? 'text-[var(--sc-accent)]' : 'text-white/75'
                  }`}
                >
                  {muted ? '0%' : `${Math.round(volume * 100)}%`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {(media.showTitle || media.showSeasons) && currentTime < 240 && (
                <button
                  type="button"
                  onClick={() => seekBy(85)}
                  title="Pular abertura (+85s)"
                  className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--sc-accent)]/60 bg-[var(--sc-accent)]/20 px-3 text-xs font-bold text-white hover:bg-[var(--sc-accent)]/35 cursor-pointer"
                >
                  <FastForward className="h-3.5 w-3.5 text-[var(--sc-accent)]" />
                  <span>Pular abertura</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const speeds = [0.75, 1, 1.25, 1.5, 2]
                  const idx = speeds.indexOf(playbackRate)
                  setPlaybackRate(speeds[(idx + 1) % speeds.length])
                }}
                title="Velocidade de reprodução"
                className="flex h-9 items-center justify-center rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold tabular-nums text-white hover:bg-white/20"
              >
                {playbackRate}x
              </button>
              {media.nextEpisode && onPlayNext && (
                <button
                  type="button"
                  onClick={() => onPlayNext(media.nextEpisode!)}
                  title="Próximo episódio"
                  aria-label="Próximo episódio"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              )}
              {media.showSeasons && media.showSeasons.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackMenuOpen(false)
                    setEpisodesMenuOpen((value) => !value)
                  }}
                  title="Episódios"
                  aria-label="Episódios"
                  className={`flex h-9 w-9 items-center justify-center rounded-full border text-white transition ${
                    episodesMenuOpen
                      ? 'border-white bg-white/25'
                      : 'border-white/15 bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <ListVideo className="h-4 w-4" />
                </button>
              )}
              {media.alternativeSources && media.alternativeSources.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackMenuOpen(false)
                    setEpisodesMenuOpen(false)
                    setSourcesMenuOpen((value) => !value)
                  }}
                  title="Trocar fonte de reprodução mantendo o ponto atual"
                  aria-label="Trocar fonte"
                  className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold text-white transition cursor-pointer ${
                    sourcesMenuOpen
                      ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)]/25'
                      : 'border-white/15 bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <Layers className="h-4 w-4 text-[var(--sc-accent)]" />
                  <span className="hidden sm:inline">Fontes ({media.alternativeSources.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEpisodesMenuOpen(false)
                  setSourcesMenuOpen(false)
                  setTrackMenuOpen((value) => !value)
                }}
                title="Idioma e legendas"
                aria-label="Idioma e legendas"
                className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 sm:px-3.5"
              >
                <Subtitles className="h-4 w-4" />
                <span className="hidden sm:inline">Idioma e legendas</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Tela cheia (F)"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Netflix-style Episode Selector Drawer */}
        {episodesMenuOpen && (
          <PlayerEpisodesDrawer
            media={media}
            selectedSeason={selectedEpisodeSeason}
            hoveredEpisodeId={hoveredEpisodeId}
            onSelectSeason={setSelectedEpisodeSeason}
            onHoverEpisode={setHoveredEpisodeId}
            onClose={() => setEpisodesMenuOpen(false)}
            onPlayNext={onPlayNext}
          />
        )}

        {/* Netflix-style Paused Overlay */}
        {showPausedInfo && isPaused && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center bg-gradient-to-r from-black/85 via-black/45 to-transparent p-10">
            <div className="max-w-xl">
              <p className="m-0 text-xs font-bold uppercase tracking-widest text-[var(--sc-text-secondary)]">
                Você está assistindo a
              </p>
              <h3 className="mt-2 mb-0 text-3xl font-black text-white sm:text-4xl">
                {media.title}
              </h3>
              {media.year && (
                <p className="mt-2 mb-0 text-sm font-semibold text-[var(--sc-text-secondary)]">
                  {media.year}
                </p>
              )}
              {media.overview && (
                <p className="mt-3 mb-0 line-clamp-4 text-sm leading-relaxed text-white/80">
                  {media.overview}
                </p>
              )}
              <span className="mt-5 inline-block rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                Pausado
              </span>
            </div>
          </div>
        )}

        {/* Netflix-style Next Episode Countdown */}
        {nextCountdown !== null && media.nextEpisode && onPlayNext && (
          <div className="absolute right-8 bottom-20 z-30 flex max-w-sm flex-col gap-3 rounded-[var(--sc-radius-lg)] border border-white/20 bg-[#14161f]/95 p-5 shadow-2xl backdrop-blur-xl">
            <p className="m-0 text-[11px] font-bold uppercase tracking-widest text-[var(--sc-accent)]">
              Próximo episódio em {nextCountdown}s
            </p>
            <strong className="text-sm text-white">{media.nextEpisode.title}</strong>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onPlayNext(media.nextEpisode!)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-[var(--sc-radius-sm)] bg-white px-3 py-2 text-xs font-bold text-neutral-950 hover:bg-white/90"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Assistir agora
              </button>
              <button
                type="button"
                onClick={() => setNextCountdown(null)}
                className="rounded-[var(--sc-radius-sm)] border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Quick In-Player Source Switcher */}
        {sourcesMenuOpen && media.alternativeSources && media.alternativeSources.length > 1 && (
          <div className="pointer-events-auto absolute right-6 bottom-20 z-30 w-96 max-w-[calc(100vw-2rem)] rounded-[var(--sc-radius-lg)] border border-white/15 bg-[#11131b]/95 p-4 shadow-2xl backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h4 className="m-0 text-sm font-bold text-white">Trocar Fonte</h4>
                <p className="m-0 text-[11px] text-white/60">Mantém a posição atual ({formatClock(currentTime)})</p>
              </div>
              <button
                type="button"
                onClick={() => setSourcesMenuOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-2.5 flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'pt-br', label: 'PT-BR' },
                  { id: 'pt-sub', label: 'Legendado' },
                  { id: 'en', label: 'Inglês' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSourcesLangFilter(pill.id)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    sourcesLangFilter === pill.id
                      ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)]/20 text-[var(--sc-accent)]'
                      : 'border-white/15 bg-white/5 text-white/70 hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {media.alternativeSources
                .filter((src) => sourcesLangFilter === 'all' || src.langCategory === sourcesLangFilter)
                .map((src) => {
                const isActive = playbackUrl === src.url
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      if (!isActive) switchPlaybackSource(src.url)
                    }}
                    className={`flex w-full flex-col gap-1 rounded-[var(--sc-radius-md)] border p-2.5 text-left transition cursor-pointer ${
                      isActive
                        ? 'border-[var(--sc-accent)] bg-[var(--sc-accent)]/20'
                        : 'border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-white">{src.label}</span>
                      {isActive && (
                        <span className="rounded-full bg-[var(--sc-accent)] px-2 py-0.5 text-[10px] font-bold text-[#090a0d]">
                          Em uso
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {src.badges?.map((b) => (
                        <LanguageFlagBadge key={`${src.id}-${b}`} label={b} />
                      ))}
                      {typeof src.seeders === 'number' && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {src.seeders} seeds
                        </span>
                      )}
                      {src.sizeLabel && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/75">
                          {src.sizeLabel}
                        </span>
                      )}
                    </div>
                    {src.detail && <p className="m-0 line-clamp-1 text-[11px] text-white/60">{src.detail}</p>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Watch Party Popover */}
        {partyOpen && !isMinimized && (
          <div className="pointer-events-auto absolute top-20 right-6 z-30 w-80 max-w-[calc(100vw-2rem)] space-y-3 rounded-[var(--sc-radius-lg)] border border-white/15 bg-[#11131b]/95 p-4 text-xs text-white shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Watch Party · Assistir Junto</strong>
              <button type="button" onClick={() => setPartyOpen(false)} className="text-white/60 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            {!partyCode ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/party/create', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ title: media.title, mediaUrl: playbackUrl, positionSec: currentTime, paused: isPaused }),
                    })
                    const d = await res.json().catch(() => null)
                    if (d?.code) setPartyCode(d.code)
                  }}
                  className="w-full rounded-lg bg-[var(--sc-accent)] py-2 font-bold text-[#090a0d] cursor-pointer"
                >
                  Criar Sala Agora
                </button>
                <div className="flex gap-2">
                  <input
                    value={partyJoinInput}
                    onChange={(e) => setPartyJoinInput(e.target.value.toUpperCase())}
                    placeholder="Código da sala (ex: A1B2C3)"
                    className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (partyJoinInput.trim()) setPartyCode(partyJoinInput.trim().toUpperCase())
                    }}
                    className="rounded-lg border border-white/15 bg-white/10 px-3 font-semibold hover:bg-white/20 cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-lg bg-white/10 px-3 py-2">
                  <span>Sala: <strong className="text-[var(--sc-accent)]">{partyCode}</strong></span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(partyCode)}
                    className="inline-flex items-center gap-1 text-[11px] text-white/80 hover:text-white cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copiar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void fetch(`/api/party/${encodeURIComponent(partyCode)}/sync`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ positionSec: currentTime, paused: isPaused, sender: profileId }),
                    })
                  }}
                  className="w-full rounded-lg border border-white/15 bg-white/10 py-1.5 font-semibold hover:bg-white/20 cursor-pointer"
                >
                  Sincronizar meu tempo ({formatClock(currentTime)})
                </button>
                <div className="max-h-28 space-y-1 overflow-y-auto rounded-lg bg-black/40 p-2">
                  {partyMessages.length === 0 ? (
                    <p className="m-0 text-[11px] text-white/45">Sem mensagens ainda.</p>
                  ) : (
                    partyMessages.map((m) => (
                      <p key={m.id} className="m-0 text-[11px]">
                        <strong className="text-[var(--sc-accent)]">{m.sender}:</strong> {m.text}
                      </p>
                    ))
                  )}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (!partyChatInput.trim()) return
                    await fetch(`/api/party/${encodeURIComponent(partyCode)}/chat`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ sender: profileId.replace(/^profile-/, ''), text: partyChatInput }),
                    })
                    setPartyChatInput('')
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    value={partyChatInput}
                    onChange={(e) => setPartyChatInput(e.target.value)}
                    placeholder="Mensagem rápida..."
                    className="flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-white"
                  />
                  <button type="submit" className="rounded-lg bg-[var(--sc-accent)] px-2.5 text-[#090a0d] cursor-pointer">
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Phone Remote Control QR Popover */}
        {remoteOpen && !isMinimized && (
          <div className="pointer-events-auto absolute top-20 right-6 z-30 w-72 space-y-3 rounded-[var(--sc-radius-lg)] border border-white/15 bg-[#11131b]/95 p-4 text-center text-xs text-white shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Controle no Celular</strong>
              <button type="button" onClick={() => setRemoteOpen(false)} className="text-white/60 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            {remoteQrUrl && <img src={remoteQrUrl} alt="QR Controle Remoto" className="mx-auto h-36 w-36 rounded-lg bg-white p-1.5" />}
            <p className="m-0 text-[11px] text-white/70">
              Escaneie no mesmo Wi-Fi para controlar toda a sessão (Play, Pause, Volume e Próximo Ep).
            </p>
            {remoteTargetUrl && (
              <p className="m-0 break-all rounded bg-white/5 px-2 py-1 font-mono text-[10px] text-amber-300">
                {remoteTargetUrl}
              </p>
            )}
            <a
              href={remoteTargetUrl || `/?remote=${encodeURIComponent(remoteSession)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              Abrir link ({remoteSession})
            </a>
          </div>
        )}

        {/* Netflix-style Two-Column Idioma | Legendas Popover */}
        {trackMenuOpen && (
          <PlayerTrackMenu
            audioTracks={streamInfo?.audio ?? []}
            embeddedSubtitles={streamInfo?.subtitles ?? []}
            subtitleTracks={
              droppedSubUrl
                ? [
                    ...subtitleTracks,
                    { label: 'Legenda local (arrastada)', url: droppedSubUrl },
                  ]
                : subtitleTracks
            }
            audioStream={audioStream}
            subtitleStream={subtitleStream}
            selectedSubtitleUrl={selectedSubtitleUrl}
            secondarySubtitleUrl={secondarySubtitleUrl}
            dualSubLayout={dualSubLayout}
            dualSubColor={dualSubColor}
            loadingAddonSubs={loadingAddonSubs}
            addonSubsNotice={addonSubsNotice}
            subtitleOffsetSec={subtitleOffsetSec}
            subtitleSize={subtitleSize}
            subtitleBg={subtitleBg}
            onChangeAudio={changeAudioStream}
            onChangeEmbeddedSubtitle={changeSubtitleStream}
            onSelectExternalSubtitle={setSelectedSubtitleUrl}
            onSelectSecondarySubtitle={setSecondarySubtitleUrl}
            onChangeDualSubLayout={(layout) => {
              setDualSubLayout(layout)
              try {
                localStorage.setItem('sc_dual_sub_layout', layout)
              } catch {
                // ignore
              }
            }}
            onChangeDualSubColor={(color) => {
              setDualSubColor(color)
              try {
                localStorage.setItem('sc_dual_sub_color', color)
              } catch {
                // ignore
              }
            }}
            onFetchAddonSubtitles={() => void fetchAddonSubtitlesInPlayer()}
            onAdjustSubtitleOffset={adjustSubtitleOffset}
            onChangeSubtitleSize={setSubtitleSize}
            onChangeSubtitleBg={(bg) => {
              setSubtitleBg(bg)
              try {
                localStorage.setItem('sc_sub_bg', bg)
              } catch {
                // ignore
              }
            }}
          />
        )}

        {/* Temporary 2x Hold Badge */}
        {tempSpeed2x && (
          <div className="pointer-events-none absolute top-6 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[var(--sc-accent)]/60 bg-black/80 px-4 py-1 text-xs font-bold text-[var(--sc-accent)]">
            2x
          </div>
        )}

        {/* Optional Fullscreen Clock */}
        {fullscreenClock && !isMinimized && (
          <div className="sc-tabular pointer-events-none absolute top-5 right-20 z-20 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-xs font-semibold text-white/85">
            {clockLabel}
          </div>
        )}

        {/* Stream Quality & Stats Overlay (Hold/Toggle D) */}
        {showStatsOverlay && !isMinimized && (
          <div className="sc-mono pointer-events-auto absolute top-20 left-6 z-30 w-64 space-y-1.5 rounded-[var(--sc-radius-md)] border border-white/15 bg-black/85 p-3.5 text-[11px] text-white backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5 font-sans text-xs font-bold">
              <span>Estatísticas do Stream</span>
              <button type="button" onClick={() => setShowStatsOverlay(false)} className="text-white/60 hover:text-white cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Resolução</span>
              <span>
                {videoResolution.w}×{videoResolution.h}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Buffer</span>
              <span>{bufferedPct}%</span>
            </div>
            {torrentStats && playbackUrl.includes('infoHash=') && (
              <>
                <div className="flex justify-between">
                  <span className="text-white/60">Cache em disco</span>
                  <span>
                    {Math.round(torrentStats.progress * 100)}% ({formatBytesCompact(torrentStats.downloadedBytes)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Velocidade / Peers</span>
                  <span>
                    {formatSpeedCompact(torrentStats.downloadSpeed)} · {torrentStats.numPeers}p
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-white/60">Velocidade</span>
              <span>{playbackRate}x</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Escala (Z)</span>
              <span>{videoScale}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Volume</span>
              <span>{muted ? '0%' : `${Math.round(volume * 100)}%`}</span>
            </div>
          </div>
        )}

        {/* Right-Click Context Menu */}
        {contextMenu && (
          <div
            className="pointer-events-auto fixed z-50 w-52 space-y-1 rounded-[var(--sc-radius-md)] border border-white/15 bg-[#12141c]/95 p-1.5 text-xs text-white shadow-2xl backdrop-blur-xl"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onMouseLeave={() => setContextMenu(null)}
          >
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(playbackUrl).catch(() => undefined)
                setContextMenu(null)
                setSeekToast('Link copiado')
                window.setTimeout(() => setSeekToast(''), 1200)
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-white/10 cursor-pointer"
            >
              <span>Copiar link do stream</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoScale((prev) => (prev === 'contain' ? 'cover' : prev === 'cover' ? 'fill' : 'contain'))
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-white/10 cursor-pointer"
            >
              <span>Escala: {videoScale}</span>
              <span className="text-[10px] text-white/50">Z</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFullscreenClock((prev) => {
                  const next = !prev
                  try {
                    localStorage.setItem(`savano-cine-fs-clock:${profileId}`, next ? '1' : '0')
                  } catch {
                    // ignore
                  }
                  return next
                })
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-white/10 cursor-pointer"
            >
              <span>Relógio: {fullscreenClock ? 'Ativo' : 'Oculto'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowStatsOverlay((prev) => !prev)
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-white/10 cursor-pointer"
            >
              <span>Estatísticas</span>
              <span className="text-[10px] text-white/50">D</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowShortcutsModal(true)
                setContextMenu(null)
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left hover:bg-white/10 cursor-pointer"
            >
              <span>Atalhos de teclado</span>
              <span className="text-[10px] text-white/50">?</span>
            </button>
          </div>
        )}

        {/* Keyboard Shortcuts Guide Modal */}
        {showShortcutsModal && (
          <div
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowShortcutsModal(false)}
          >
            <div
              className="w-full max-w-md space-y-3 rounded-[var(--sc-radius-xl)] border border-white/15 bg-[#12141c] p-5 text-xs text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <strong className="text-sm">Atalhos do Player</strong>
                <button type="button" onClick={() => setShowShortcutsModal(false)} className="text-white/60 hover:text-white cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['Espaço / K', 'Play / Pausar'],
                  ['Segurar Espaço', 'Acelerar 2x'],
                  ['← / →', 'Voltar / Avançar 10s'],
                  ['↑ / ↓ ou Scroll', 'Volume'],
                  ['M', 'Silenciar'],
                  ['C', 'Idioma e legendas'],
                  ['Shift + N', 'Próximo episódio'],
                  ['F', 'Tela cheia'],
                  ['Z', 'Escala (Contain/Cover/Fill)'],
                  ['D', 'Estatísticas do stream'],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between gap-2 rounded bg-white/5 px-2.5 py-1.5">
                    <span className="text-white/75">{desc}</span>
                    <kbd className="sc-mono rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--sc-accent)]">
                      {key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
