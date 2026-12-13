/**
 * Fetch with a hard timeout so mobile flows never hang forever on flaky 4G/Wi-Fi.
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
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), Math.max(1500, timeoutMs))
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}
