import { useEffect, useState } from 'react'

const colorCache = new Map<string, string>()

function clampChannel(value: number, min = 35, max = 235): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

/**
 * Extracts a safe, vibrant ambient RGB color from an image URL using a 16x16 Canvas sample.
 * Falls back cleanly on CORS errors or missing images.
 */
export function extractAmbientColor(imageUrl: string, fallback = 'rgb(245, 158, 11)'): Promise<string> {
  if (!imageUrl) return Promise.resolve(fallback)
  const cached = colorCache.get(imageUrl)
  if (cached) return Promise.resolve(cached)

  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(fallback)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    let settled = false
    const finish = (result: string) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    const timer = window.setTimeout(() => finish(fallback), 2500)

    img.onload = () => {
      window.clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 16
        canvas.height = 16
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          finish(fallback)
          return
        }
        ctx.drawImage(img, 0, 0, 16, 16)
        const { data } = ctx.getImageData(0, 0, 16, 16)
        let rSum = 0
        let gSum = 0
        let bSum = 0
        let weightSum = 0

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const a = data[i + 3]
          if (a < 120) continue
          const maxC = Math.max(r, g, b)
          const minC = Math.min(r, g, b)
          const sat = maxC === 0 ? 0 : (maxC - minC) / maxC
          const lum = (maxC + minC) / 510
          if (lum < 0.08 || lum > 0.92) continue
          const weight = 0.35 + sat * 1.65
          rSum += r * weight
          gSum += g * weight
          bSum += b * weight
          weightSum += weight
        }

        if (weightSum <= 0) {
          finish(fallback)
          return
        }

        const r = clampChannel(rSum / weightSum)
        const g = clampChannel(gSum / weightSum)
        const b = clampChannel(bSum / weightSum)
        const result = `rgb(${r}, ${g}, ${b})`
        colorCache.set(imageUrl, result)
        finish(result)
      } catch {
        finish(fallback)
      }
    }

    img.onerror = () => {
      window.clearTimeout(timer)
      finish(fallback)
    }

    img.src = imageUrl
  })
}

/** React hook that resolves and caches the ambient glow color for a poster/backdrop URL. */
export function useAmbientColor(imageUrl?: string | null, fallback = 'rgb(245, 158, 11)'): string {
  const [resolved, setResolved] = useState<{ url: string; color: string } | null>(null)

  useEffect(() => {
    if (!imageUrl) return
    let active = true
    void extractAmbientColor(imageUrl, fallback).then((color) => {
      if (active) setResolved({ url: imageUrl, color })
    })
    return () => {
      active = false
    }
  }, [imageUrl, fallback])

  if (!imageUrl) return fallback
  if (colorCache.has(imageUrl)) return colorCache.get(imageUrl)!
  if (resolved && resolved.url === imageUrl) return resolved.color
  return fallback
}
