/**
 * Fetch with a hard timeout and one automatic retry so mobile flows never hang forever on
 * flaky 4G/Wi-Fi (and survive Chromium aborting a burst of parallel requests on cold start).
 * A caller-provided signal wins; otherwise a fresh AbortController is used.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 12000,
): Promise<Response> {
  if (typeof window === 'undefined' || typeof AbortController === 'undefined') {
    return fetch(input, init)
  }
  if (init.signal) return fetch(input, init)

  const attempt = async (): Promise<Response> => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), Math.max(1500, timeoutMs))
    try {
      return await fetch(input, { ...init, signal: controller.signal })
    } finally {
      window.clearTimeout(timer)
    }
  }

  try {
    return await attempt()
  } catch (error) {
    // Retrying a non-idempotent POST could duplicate writes, so only retry safe methods.
    const method = String(init.method || 'GET').toUpperCase()
    const retryable = method === 'GET' || method === 'HEAD' || method === 'OPTIONS'
    if (!retryable) throw error
    await new Promise((resolve) => window.setTimeout(resolve, 220))
    return attempt()
  }
}
