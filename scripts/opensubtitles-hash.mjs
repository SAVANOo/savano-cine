import { closeSync, openSync, readSync, statSync } from 'node:fs'

const CHUNK_SIZE = 65536
const MIN_SIZE = CHUNK_SIZE * 2

/**
 * Computes the OpenSubtitles file hash (first 64KB + last 64KB + file size)
 * and returns `{ hash, size }`, or `null` when the file is too small/unreadable.
 * Reference: https://trac.opensubtitles.org/projects/opensubtitles/wiki/HashSourceCodes
 */
export function computeOpenSubtitlesHash(filePath) {
  let fd
  try {
    const stats = statSync(filePath)
    const size = stats.size
    if (!Number.isFinite(size) || size < MIN_SIZE) return null
    fd = openSync(filePath, 'r')
    const start = Buffer.alloc(CHUNK_SIZE)
    const end = Buffer.alloc(CHUNK_SIZE)
    readSync(fd, start, 0, CHUNK_SIZE, 0)
    readSync(fd, end, 0, CHUNK_SIZE, size - CHUNK_SIZE)
    let hash = BigInt(size)
    const mask = 0xffffffffffffffffn
    for (const buf of [start, end]) {
      for (let offset = 0; offset < CHUNK_SIZE; offset += 8) {
        hash = (hash + buf.readBigUInt64LE(offset)) & mask
      }
    }
    return { hash: hash.toString(16).padStart(16, '0'), size }
  } catch {
    return null
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
