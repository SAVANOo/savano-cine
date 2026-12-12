/**
 * Routes external artwork through `/api/artwork-proxy` so heavy CDN posters are
 * cached on disk by Savano Cine (bounded LRU + `Cache-Control`), which keeps
 * online catalogs usable on slow mobile connections. Local/relative URLs pass through.
 */
export function proxiedArtwork(url?: string | null): string | undefined {
  if (!url) return undefined
  if (!/^https?:\/\//i.test(url)) return url
  return `/api/artwork-proxy?url=${encodeURIComponent(url)}`
}
