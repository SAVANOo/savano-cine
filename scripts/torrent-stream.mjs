import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const INFO_HASH_RE = /^(?:[a-f0-9]{40}|[a-z2-7]{32})$/i
const VIDEO_EXT_RE = /\.(mp4|m4v|webm|mkv|avi|mov)$/i
const TRANSCODE_EXT_RE = /\.(mkv|avi|mov|flv|wmv)$/i
const TORRENT_CACHE_ROOT = path.resolve(process.cwd(), 'data', 'torrent-cache')
const CACHE_INDEX_PATH = path.join(TORRENT_CACHE_ROOT, 'cache-index.json')
const IDLE_CLEANUP_MS = 30 * 60 * 1000

const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://tracker.bittor.pw:1337/announce',
  'udp://tracker.dler.org:6969/announce',
  'udp://tracker.cyberia.is:6969/announce',
  'udp://tracker.moeking.me:6969/announce',
  'udp://explodie.org:6969/announce',
  'udp://tracker.tiny-vps.com:6969/announce',
  'udp://tracker.dump.cl:6969/announce',
  'udp://tracker.theoks.net:6969/announce',
  'udp://tracker-udp.gbitt.info:80/announce',
  'udp://retracker01-msk-virt.corbina.net:80/announce',
  'udp://p4p.arenabg.com:1337/announce',
  'udp://movies.zsw.ca:6969/announce',
  'http://tracker.opentrackr.org:1337/announce',
  'http://tracker.gbitt.info:80/announce',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
]

let clientPromise = null
const activeTorrents = new Map()
let torrentLimits = { maxConns: 150, downloadLimitKbps: 0, uploadLimitKbps: 0, cacheMaxGb: 15 }

let internalRawServerPromise = null
const internalRawToken = randomBytes(16).toString('hex')
let internalRawPort = 0

function ensureCacheRoot() {
  mkdirSync(TORRENT_CACHE_ROOT, { recursive: true })
}

function readCacheIndex() {
  try {
    if (!existsSync(CACHE_INDEX_PATH)) return {}
    const parsed = JSON.parse(readFileSync(CACHE_INDEX_PATH, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeCacheIndex(index) {
  try {
    ensureCacheRoot()
    writeFileSync(CACHE_INDEX_PATH, JSON.stringify(index, null, 2), 'utf8')
  } catch {
    // ignore index write errors
  }
}

function touchCacheIndexEntry(key, patch = {}) {
  const index = readCacheIndex()
  const prev = index[key] && typeof index[key] === 'object' ? index[key] : {}
  index[key] = {
    name: prev.name || key,
    totalBytes: prev.totalBytes || 0,
    completed: Boolean(prev.completed),
    ...patch,
    lastAccessMs: Date.now(),
  }
  writeCacheIndex(index)
}

function getDirectorySizeBytes(dirPath) {
  let total = 0
  try {
    const entries = readdirSync(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name)
      try {
        if (entry.isDirectory()) {
          total += getDirectorySizeBytes(fullPath)
        } else if (entry.isFile()) {
          total += statSync(fullPath).size
        }
      } catch {
        // ignore transient file error
      }
    }
  } catch {
    // ignore missing dir
  }
  return total
}

export function getTorrentCacheStats() {
  ensureCacheRoot()
  const index = readCacheIndex()
  const items = []
  let usedBytes = 0
  try {
    const entries = readdirSync(TORRENT_CACHE_ROOT, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const key = entry.name.toLowerCase()
      const dirPath = path.join(TORRENT_CACHE_ROOT, entry.name)
      const sizeBytes = getDirectorySizeBytes(dirPath)
      usedBytes += sizeBytes
      let mtimeMs = 0
      try {
        mtimeMs = statSync(dirPath).mtimeMs
      } catch {
        mtimeMs = Date.now()
      }
      const meta = index[key] || {}
      items.push({
        infoHash: key,
        name: meta.name || key,
        sizeBytes,
        totalBytes: Number(meta.totalBytes || 0),
        completed: Boolean(meta.completed),
        active: activeTorrents.has(key),
        lastAccessMs: Number(meta.lastAccessMs || mtimeMs || 0),
      })
    }
  } catch {
    // ignore read dir error
  }
  items.sort((a, b) => b.lastAccessMs - a.lastAccessMs)
  return {
    cacheDir: TORRENT_CACHE_ROOT,
    cacheMaxGb: torrentLimits.cacheMaxGb,
    usedBytes,
    itemCount: items.length,
    items,
  }
}

export function evictTorrentCacheIfNeeded(preserveKey = '') {
  const maxBytes = Math.max(1, torrentLimits.cacheMaxGb) * 1024 * 1024 * 1024
  const stats = getTorrentCacheStats()
  if (stats.usedBytes <= maxBytes) return { evicted: 0, usedBytes: stats.usedBytes }

  let currentBytes = stats.usedBytes
  let evicted = 0
  const index = readCacheIndex()
  // Oldest first
  const candidates = [...stats.items].sort((a, b) => a.lastAccessMs - b.lastAccessMs)
  for (const item of candidates) {
    if (currentBytes <= maxBytes) break
    if (item.active || item.infoHash === preserveKey) continue
    const dirPath = path.join(TORRENT_CACHE_ROOT, item.infoHash)
    try {
      rmSync(dirPath, { recursive: true, force: true })
      delete index[item.infoHash]
      currentBytes = Math.max(0, currentBytes - item.sizeBytes)
      evicted += 1
    } catch {
      // ignore removal error
    }
  }
  if (evicted > 0) writeCacheIndex(index)
  return { evicted, usedBytes: currentBytes }
}

export function clearTorrentCache() {
  const stats = getTorrentCacheStats()
  const index = readCacheIndex()
  let clearedCount = 0
  let freedBytes = 0
  for (const item of stats.items) {
    if (item.active) continue
    const dirPath = path.join(TORRENT_CACHE_ROOT, item.infoHash)
    try {
      rmSync(dirPath, { recursive: true, force: true })
      delete index[item.infoHash]
      clearedCount += 1
      freedBytes += item.sizeBytes
    } catch {
      // ignore removal error
    }
  }
  writeCacheIndex(index)
  return { clearedCount, freedBytes }
}

export function getTorrentLimits() {
  return { ...torrentLimits }
}

export async function setTorrentLimits({ maxConns, downloadLimitKbps, uploadLimitKbps, cacheMaxGb }) {
  if (Number.isFinite(Number(maxConns)) && Number(maxConns) >= 5) {
    torrentLimits.maxConns = Math.min(300, Math.floor(Number(maxConns)))
  }
  if (Number.isFinite(Number(downloadLimitKbps)) && Number(downloadLimitKbps) >= 0) {
    torrentLimits.downloadLimitKbps = Math.floor(Number(downloadLimitKbps))
  }
  if (Number.isFinite(Number(uploadLimitKbps)) && Number(uploadLimitKbps) >= 0) {
    torrentLimits.uploadLimitKbps = Math.floor(Number(uploadLimitKbps))
  }
  if (Number.isFinite(Number(cacheMaxGb)) && Number(cacheMaxGb) >= 1) {
    torrentLimits.cacheMaxGb = Math.min(100, Math.floor(Number(cacheMaxGb)))
  }
  if (clientPromise) {
    try {
      const client = await clientPromise
      if (typeof client.throttleDownload === 'function') {
        client.throttleDownload(torrentLimits.downloadLimitKbps > 0 ? torrentLimits.downloadLimitKbps * 1024 : -1)
      }
      if (typeof client.throttleUpload === 'function') {
        client.throttleUpload(torrentLimits.uploadLimitKbps > 0 ? torrentLimits.uploadLimitKbps * 1024 : -1)
      }
    } catch {
      // ignore if client not ready
    }
  }
  evictTorrentCacheIfNeeded()
  return getTorrentLimits()
}

export function isValidInfoHash(infoHash) {
  return typeof infoHash === 'string' && INFO_HASH_RE.test(infoHash.trim())
}

let processGuardInstalled = false

async function getClient() {
  if (!processGuardInstalled) {
    processGuardInstalled = true
    process.on('uncaughtException', (err) => {
      const code = err && typeof err === 'object' ? String(err.code || '') : ''
      const msg = err instanceof Error ? err.message : String(err || '')
      if (
        code === 'ERR_DATA_CHANNEL' ||
        code === 'PREMATURE_CLOSE' ||
        code === 'ERR_STREAM_PREMATURE_CLOSE' ||
        code === 'ECONNRESET' ||
        code === 'ECONNABORTED' ||
        code === 'EPIPE' ||
        code === 'ETIMEDOUT' ||
        msg.includes('User-Initiated Abort') ||
        msg.includes('DataChannel') ||
        msg.includes('write after end')
      ) {
        return
      }
      console.error('[torrent-stream uncaughtException]', err)
    })
    process.on('unhandledRejection', (reason) => {
      console.error('[torrent-stream unhandledRejection]', reason)
    })
  }
  if (!clientPromise) {
    clientPromise = import('webtorrent').then(({ default: WebTorrent }) => {
      ensureCacheRoot()
      let client
      try {
        client = new WebTorrent({
          maxConns: torrentLimits.maxConns,
          dht: true,
          lsd: true,
          utp: true,
          natUpnp: true,
          natPmp: true,
        })
      } catch {
        client = new WebTorrent({ maxConns: torrentLimits.maxConns })
      }
      client.on('error', () => {
        // prevent unhandled client error crashes
      })
      return client
    })
  }
  return clientPromise
}

function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase()
  if (ext === '.webm') return 'video/webm'
  if (ext === '.mkv') return 'video/x-matroska'
  return 'video/mp4'
}

function resolveDiskFilePath(entry, file) {
  if (!entry?.downloadPath || !file?.path) return null
  const candidate = path.resolve(entry.downloadPath, file.path)
  if (!candidate.startsWith(entry.downloadPath)) return null
  return candidate
}

function isFileFullyCached(entry, file) {
  if (!file || !file.length) return false
  if ((file.downloaded || 0) < file.length) return false
  const diskPath = resolveDiskFilePath(entry, file)
  if (!diskPath) return false
  try {
    return existsSync(diskPath) && statSync(diskPath).size >= file.length
  } catch {
    return false
  }
}

async function ensureInternalRawServer() {
  if (internalRawServerPromise) return internalRawServerPromise
  internalRawServerPromise = new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
        const parts = reqUrl.pathname.split('/').filter(Boolean)
        if (parts.length !== 3 || parts[0] !== internalRawToken) {
          res.writeHead(404)
          res.end()
          return
        }
        const key = parts[1].toLowerCase()
        const fileIdx = Number(parts[2])
        const entry = activeTorrents.get(key)
        if (!entry?.torrent || !Number.isInteger(fileIdx)) {
          res.writeHead(404)
          res.end()
          return
        }
        const file = entry.torrent.files?.[fileIdx]
        if (!file) {
          res.writeHead(404)
          res.end()
          return
        }

        touchTorrent(key)
        const total = file.length
        const mime = getMimeType(file.name)
        const range = req.headers.range
        let start = 0
        let end = Math.max(0, total - 1)
        let statusCode = 200

        if (range) {
          const match = /^bytes=(\d+)-(\d*)$/.exec(String(range))
          if (!match) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` })
            res.end()
            return
          }
          start = Number(match[1])
          end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1
          if (start >= total || start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` })
            res.end()
            return
          }
          statusCode = 206
        }

        const headers = {
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': mime,
        }
        if (statusCode === 206) {
          headers['Content-Range'] = `bytes ${start}-${end}/${total}`
        }

        res.writeHead(statusCode, headers)
        if (req.method === 'HEAD') {
          res.end()
          return
        }

        const diskPath = isFileFullyCached(entry, file) ? resolveDiskFilePath(entry, file) : null
        let stream
        if (diskPath) {
          stream = createReadStream(diskPath, { start, end })
        } else {
          if (start > 0) {
            prioritizeSequentialWindow(entry.torrent, file, start)
          }
          stream = file.createReadStream({ start, end })
        }
        stream.on('error', () => {
          if (!res.writableEnded) res.destroy()
        })
        res.on('error', () => stream.destroy())
        req.on('close', () => stream.destroy())
        stream.pipe(res)
      } catch {
        if (!res.headersSent) res.writeHead(500)
        res.end()
      }
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      internalRawPort = typeof addr === 'object' && addr ? addr.port : 0
      server.unref?.()
      resolve(internalRawPort)
    })
  })
  return internalRawServerPromise
}

function touchTorrent(key) {
  const entry = activeTorrents.get(key)
  if (!entry) return
  if (entry.idleTimer) clearTimeout(entry.idleTimer)
  entry.idleTimer = setTimeout(() => {
    void stopTorrentStream(key, { deleteFiles: false })
  }, IDLE_CLEANUP_MS)
  entry.idleTimer.unref?.()
}

function mergeTrackers(extraTrackers = []) {
  const validExtra = (Array.isArray(extraTrackers) ? extraTrackers : [])
    .map((tr) => String(tr || '').trim())
    .filter((tr) => /^(udp|http|https|wss):\/\//i.test(tr))
  return [...new Set([...validExtra, ...DEFAULT_TRACKERS])]
}

async function ensureTorrent(infoHash, extraTrackers = []) {
  const key = infoHash.trim().toLowerCase()
  if (!isValidInfoHash(key)) {
    throw new Error('infoHash inválido.')
  }
  const existing = activeTorrents.get(key)
  if (existing) {
    touchTorrent(key)
    touchCacheIndexEntry(key)
    return existing.readyPromise
  }

  evictTorrentCacheIfNeeded(key)
  const client = await getClient()
  const downloadPath = path.join(TORRENT_CACHE_ROOT, key)
  mkdirSync(downloadPath, { recursive: true })

  const trackers = mergeTrackers(extraTrackers)
  const magnet = `magnet:?xt=urn:btih:${key}&${trackers.map((tr) => `tr=${encodeURIComponent(tr)}`).join('&')}`

  const entry = {
    torrent: null,
    downloadPath,
    idleTimer: null,
    readyPromise: null,
    selectedFileName: null,
    probedInfo: null,
  }

  entry.readyPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Tempo esgotado aguardando metadados do torrent (sem peers disponíveis).'))
    }, 25000)

    const torrent = client.add(magnet, { path: downloadPath }, (readyTorrent) => {
      clearTimeout(timeout)
      touchCacheIndexEntry(key, {
        name: readyTorrent.name || key,
        totalBytes: readyTorrent.length || 0,
        completed: Boolean(readyTorrent.done),
      })
      readyTorrent.on('done', () => {
        touchCacheIndexEntry(key, {
          name: readyTorrent.name || key,
          totalBytes: readyTorrent.length || 0,
          completed: true,
        })
        evictTorrentCacheIfNeeded(key)
      })
      resolve(readyTorrent)
    })
    entry.torrent = torrent
    setTimeout(() => {
      try {
        if (!torrent.destroyed && (torrent.numPeers || 0) < 6) {
          torrent.discovery?.tracker?.update?.()
        }
      } catch {
        // ignore re-announce errors
      }
    }, 5000).unref?.()
    torrent.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })

  activeTorrents.set(key, entry)
  touchTorrent(key)
  touchCacheIndexEntry(key)

  try {
    return await entry.readyPromise
  } catch (err) {
    await stopTorrentStream(key, { deleteFiles: true })
    throw err
  }
}

function pickTorrentFile(torrent, fileIdx) {
  const files = torrent.files || []
  if (files.length === 0) return { file: null, index: -1 }
  if (Number.isInteger(fileIdx) && fileIdx >= 0 && fileIdx < files.length) {
    return { file: files[fileIdx], index: fileIdx }
  }
  const videoFiles = files.filter((file) => VIDEO_EXT_RE.test(file.name))
  const pool = videoFiles.length > 0 ? videoFiles : files
  const chosen = [...pool].sort((a, b) => b.length - a.length)[0]
  return { file: chosen, index: files.indexOf(chosen) }
}

/** Prioritizes pieces sequentially from byteOffset forward so playback buffers ahead and caches the full movie. */
function prioritizeSequentialWindow(torrent, file, byteOffset = 0) {
  if (!torrent?.pieceLength || !Array.isArray(torrent.pieces) || torrent.pieces.length === 0) {
    file.select(1)
    return
  }
  const fileStart = file.offset || 0
  const fileEnd = fileStart + Math.max(0, file.length - 1)
  const firstPiece = Math.max(0, Math.floor(fileStart / torrent.pieceLength))
  const lastPiece = Math.min(torrent.pieces.length - 1, Math.floor(fileEnd / torrent.pieceLength))
  const cursorPiece = Math.max(
    firstPiece,
    Math.min(lastPiece, Math.floor((fileStart + Math.max(0, byteOffset)) / torrent.pieceLength)),
  )

  const bands = [
    [cursorPiece, Math.min(lastPiece, cursorPiece + 15), 20],
    [cursorPiece + 16, Math.min(lastPiece, cursorPiece + 63), 12],
    [cursorPiece + 64, Math.min(lastPiece, cursorPiece + 191), 6],
    [cursorPiece + 192, lastPiece, 2],
  ]
  for (const [from, to, priority] of bands) {
    if (from <= to) {
      torrent.select(from, to, priority)
    }
  }
  if (cursorPiece > firstPiece) {
    torrent.select(firstPiece, cursorPiece - 1, 1)
  }
}

/** Deselects all other files in multi-file torrents once and starts sequential full-file download. */
function selectExclusiveTorrentFile(torrent, file) {
  try {
    const key = torrent.infoHash?.toLowerCase()
    const entry = key ? activeTorrents.get(key) : null
    if (entry && entry.selectedFileName === file.name) {
      return
    }
    if (entry) {
      entry.selectedFileName = file.name
    }
    if (Array.isArray(torrent.pieces) && torrent.pieces.length > 0) {
      torrent.deselect(0, torrent.pieces.length - 1, false)
    }
    prioritizeSequentialWindow(torrent, file, 0)
    // Prioritize the tail (~2MB) for MP4 (moov atom) and MKV (Cues index) so seeking works immediately
    if (/\.(mp4|m4v|mkv)$/i.test(file.name) && file.length > 4 * 1024 * 1024) {
      const tailBytes = Math.min(2 * 1024 * 1024, Math.floor(file.length * 0.1))
      const tailStream = file.createReadStream({ start: file.length - tailBytes, end: file.length - 1 })
      tailStream.on('data', () => undefined)
      tailStream.on('error', () => undefined)
      setTimeout(() => tailStream.destroy(), 6000).unref?.()
    }
  } catch {
    file.select()
  }
}

async function resolveSeekableInput(torrent, entry, file, fileIndex) {
  const diskPath = isFileFullyCached(entry, file) ? resolveDiskFilePath(entry, file) : null
  if (diskPath) {
    return { input: diskPath, isLocalFile: true }
  }
  const port = await ensureInternalRawServer()
  const key = torrent.infoHash.toLowerCase()
  const resolvedIdx = fileIndex >= 0 ? fileIndex : Math.max(0, (torrent.files || []).indexOf(file))
  return {
    input: `http://127.0.0.1:${port}/${internalRawToken}/${key}/${resolvedIdx}`,
    isLocalFile: false,
  }
}

export async function prepareTorrentStream(infoHash, fileIdx = null, extraTrackers = []) {
  const torrent = await ensureTorrent(infoHash, extraTrackers)
  const { file } = pickTorrentFile(torrent, fileIdx)
  if (!file) return { ok: false, peers: torrent.numPeers || 0, numPeers: torrent.numPeers || 0, downloaded: 0 }
  selectExclusiveTorrentFile(torrent, file)
  touchTorrent(infoHash.trim().toLowerCase())
  const peers = torrent.numPeers || 0
  return {
    ok: true,
    name: file.name,
    length: file.length,
    peers,
    numPeers: peers,
    downloaded: file.downloaded || 0,
    downloadSpeed: torrent.downloadSpeed || 0,
  }
}

/** Probes a seekable torrent input via ffprobe to return full duration, audio tracks and preferred audio map. */
async function probeTorrentFileMetadata(torrent, entry, file, fileIndex) {
  if (entry?.probedInfo && (entry.probedInfo.duration > 2 || entry.probedInfo.audio.length > 0)) {
    return entry.probedInfo
  }
  const { input } = await resolveSeekableInput(torrent, entry, file, fileIndex)
  return await new Promise((resolve) => {
    const fallback = { duration: 0, audio: [], preferredAudioMap: '0:a:0?' }
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      if (entry && (value.duration > 2 || value.audio.length > 0)) {
        entry.probedInfo = value
      }
      resolve(value)
    }

    const timer = setTimeout(() => {
      try {
        ffprobeProc?.kill('SIGTERM')
      } catch {
        // ignore
      }
      finish(fallback)
    }, 5000)
    timer.unref?.()

    const ffprobeProc = spawn(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration:stream=index,codec_type:stream_tags=language,title',
        '-of',
        'json',
        '-i',
        input,
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    )

    let stdout = ''
    ffprobeProc.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8')
    })
    ffprobeProc.on('error', () => {
      clearTimeout(timer)
      finish(fallback)
    })
    ffprobeProc.on('close', () => {
      clearTimeout(timer)
      try {
        const parsed = JSON.parse(stdout)
        const dur = Number(parsed?.format?.duration)
        const duration = Number.isFinite(dur) && dur > 0 ? dur : 0
        const audioStreams = (parsed.streams || []).filter((s) => s.codec_type === 'audio')
        if (audioStreams.length === 0) return finish({ duration, audio: [], preferredAudioMap: '0:a:0?' })
        const scoreStream = (s) => {
          const lang = String(s.tags?.language || '').toLowerCase()
          const title = String(s.tags?.title || '').toLowerCase()
          if (/^(por|pt|pt-br|pob|bra)$/.test(lang) || /portugu|brasil|brazil|dublado/.test(title)) return 3
          if (/^(eng|en)$/.test(lang) || /english|ingl/.test(title)) return 2
          if (/^(rus|ru)$/.test(lang) || /russ/.test(title)) return 0
          return 1
        }
        const best = [...audioStreams].sort((a, b) => scoreStream(b) - scoreStream(a))[0]
        const audio = audioStreams.map((s) => ({
          index: s.index,
          language: String(s.tags?.language || 'und'),
          title: String(s.tags?.title || s.tags?.language || `Faixa ${s.index}`),
        }))
        finish({
          duration,
          audio,
          preferredAudioMap: best && Number.isInteger(best.index) ? `0:${best.index}` : '0:a:0?',
        })
      } catch {
        finish(fallback)
      }
    })
  })
}

export async function probeTorrentInfo(infoHash, fileIdx = null) {
  const torrent = await ensureTorrent(infoHash)
  const { file, index } = pickTorrentFile(torrent, fileIdx)
  if (!file) return null
  selectExclusiveTorrentFile(torrent, file)
  const key = infoHash.trim().toLowerCase()
  const entry = activeTorrents.get(key)
  const info = await probeTorrentFileMetadata(torrent, entry, file, index)
  return {
    duration: info.duration,
    audio: info.audio,
    subtitles: [],
    fileName: file.name,
    needsTranscode: TRANSCODE_EXT_RE.test(file.name),
  }
}

export async function getTorrentStatus(infoHash) {
  const key = String(infoHash || '').trim().toLowerCase()
  if (!isValidInfoHash(key)) return null
  const entry = activeTorrents.get(key)
  if (!entry?.torrent) {
    return {
      infoHash: key,
      active: false,
      peers: 0,
      numPeers: 0,
      progress: 0,
      downloadSpeed: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      cachedOnDisk: false,
    }
  }
  const t = entry.torrent
  const peers = t.numPeers || 0
  return {
    infoHash: key,
    active: true,
    name: t.name || key,
    peers,
    numPeers: peers,
    progress: Number((t.progress || 0).toFixed(4)),
    downloadSpeed: t.downloadSpeed || 0,
    downloadedBytes: t.downloaded || 0,
    totalBytes: t.length || 0,
    cachedOnDisk: Boolean(t.done),
  }
}

export async function stopTorrentStream(infoHash, { deleteFiles = false } = {}) {
  const key = String(infoHash || '').trim().toLowerCase()
  const entry = activeTorrents.get(key)
  if (!entry) return false
  if (entry.idleTimer) clearTimeout(entry.idleTimer)
  activeTorrents.delete(key)
  try {
    if (entry.torrent && !entry.torrent.destroyed) {
      await new Promise((resolve) => entry.torrent.destroy({ destroyStore: deleteFiles }, resolve))
    }
  } catch {
    // ignore cleanup errors
  }
  if (deleteFiles) {
    try {
      rmSync(entry.downloadPath, { recursive: true, force: true })
    } catch {
      // ignore temp removal errors
    }
  }
  return true
}

export async function serveTorrentStream(
  request,
  response,
  { infoHash, fileIdx = null, raw = false, audioStream = null, startSec = 0, trackers = [] },
) {
  const torrent = await ensureTorrent(infoHash, trackers)
  const { file, index } = pickTorrentFile(torrent, fileIdx)
  if (!file) {
    response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify({ error: 'Nenhum arquivo de vídeo encontrado no torrent.' }))
    return
  }

  const key = infoHash.trim().toLowerCase()
  const entry = activeTorrents.get(key)
  selectExclusiveTorrentFile(torrent, file)
  touchTorrent(key)
  touchCacheIndexEntry(key, { name: torrent.name || file.name, totalBytes: file.length })

  const needsTranscode = !raw && (TRANSCODE_EXT_RE.test(file.name) || audioStream !== null || Number(startSec) > 1)
  if (needsTranscode) {
    const probed = await probeTorrentFileMetadata(torrent, entry, file, index)
    const requestedAudio =
      audioStream !== null && /^\d{1,2}$/.test(String(audioStream))
        ? `0:${Number(audioStream)}`
        : probed.preferredAudioMap
    const startOffset = Number.isFinite(Number(startSec)) && Number(startSec) > 1 ? Math.floor(Number(startSec)) : 0
    const { input } = await resolveSeekableInput(torrent, entry, file, index)

    const outHeaders = {
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store',
      'X-Savano-Transcode': '1',
    }
    if (probed.duration > 2) {
      outHeaders['X-Savano-Duration'] = String(Math.round(probed.duration))
    }
    response.writeHead(200, outHeaders)

    const ffArgs = ['-hide_banner', '-loglevel', 'error', '-nostdin']
    if (startOffset > 0) {
      ffArgs.push('-ss', String(startOffset))
    }
    ffArgs.push(
      '-probesize',
      '500000',
      '-analyzeduration',
      '1000000',
      '-fflags',
      '+genpts',
      '-i',
      input,
      '-map',
      '0:v:0',
      '-map',
      requestedAudio,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1',
    )
    const ff = spawn('ffmpeg', ffArgs, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    ff.stdout.on('error', () => undefined)
    ff.stdout.pipe(response)
    const cleanup = () => {
      if (!ff.killed) ff.kill('SIGTERM')
    }
    request.on('close', cleanup)
    response.on('close', cleanup)
    ff.on('error', () => {
      cleanup()
      if (!response.headersSent) {
        response.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ error: 'Falha ao transcodificar stream torrent.' }))
      }
    })
    return
  }

  const total = file.length
  const range = request.headers.range
  const mime = getMimeType(file.name)
  const diskPath = isFileFullyCached(entry, file) ? resolveDiskFilePath(entry, file) : null

  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(String(range))
    if (!match) {
      response.writeHead(416, { 'Content-Range': `bytes */${total}` })
      response.end()
      return
    }
    const start = Number(match[1])
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1
    if (start >= total || start > end) {
      response.writeHead(416, { 'Content-Range': `bytes */${total}` })
      response.end()
      return
    }
    if (!diskPath && start > 0) {
      prioritizeSequentialWindow(torrent, file, start)
    }
    response.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': mime,
    })
    const stream = diskPath ? createReadStream(diskPath, { start, end }) : file.createReadStream({ start, end })
    stream.on('error', () => undefined)
    stream.pipe(response)
    request.on('close', () => stream.destroy())
    return
  }

  response.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': total,
    'Content-Type': mime,
  })
  const stream = diskPath ? createReadStream(diskPath) : file.createReadStream()
  stream.on('error', () => undefined)
  stream.pipe(response)
  request.on('close', () => stream.destroy())
}
