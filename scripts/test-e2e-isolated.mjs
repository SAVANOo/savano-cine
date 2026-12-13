import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const sourceDb = path.resolve('data/catalog.db')
if (!existsSync(sourceDb)) {
  console.error(`Banco base não encontrado: ${sourceDb}`)
  process.exit(1)
}

const tempDir = mkdtempSync(path.join(os.tmpdir(), 'savano-cine-e2e-'))
const tempDb = path.join(tempDir, 'catalog.db')
copyFileSync(sourceDb, tempDb)

// The Node server already serves `dist/` and the API on the same origin, exactly like the APK's
// LocalServer. Running the suite straight against it avoids the extra `vite preview` proxy hop
// (which aborted bursts of parallel requests under load and made the suite flaky).
const apiPort = process.env.E2E_API_PORT || '4184'

const apiProc = spawn(process.execPath, ['scripts/api-server.mjs'], {
  env: { ...process.env, PORT: apiPort, CINE_API_PORT: apiPort, CINE_DB_PATH: tempDb },
  stdio: 'inherit',
  windowsHide: true,
})

async function waitForUrl(url, timeoutMs = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`Timeout aguardando ${url}`)
}

/** Warms the first-hit endpoints so the first spec does not pay the cold catalog scan. */
async function warmUp(port) {
  const base = `http://127.0.0.1:${port}`
  const pin = process.env.CINE_ACCESS_PIN || '4321'
  const auth = await fetch(`${base}/api/auth/pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  }).catch(() => null)
  const cookie = (auth?.headers.get('set-cookie') || '').match(/sc_pin_ok=[^;]+/)?.[0] || ''
  const targets = [
    '/api/profiles',
    '/api/library',
    '/api/library?profileId=profile-admin',
    '/api/recommendations?profileId=profile-admin',
    '/api/sources',
    '/api/catalog/refresh',
    '/api/addons',
  ]
  for (const target of targets) {
    await fetch(`${base}${target}`, { headers: cookie ? { Cookie: cookie } : {} }).catch(() => undefined)
  }
}

let exitCode = 1
try {
  await Promise.all([
    waitForUrl(`http://127.0.0.1:${apiPort}/api/health`),
    waitForUrl(`http://127.0.0.1:${apiPort}/`),
  ])
  await warmUp(apiPort)
  const res = spawnSync('npx.cmd', ['playwright', 'test'], {
    env: { ...process.env, PLAYWRIGHT_BASE_URL: `http://127.0.0.1:${apiPort}` },
    stdio: 'inherit',
    shell: true,
    windowsHide: true,
  })
  exitCode = res.status ?? 1
} finally {
  apiProc.kill('SIGTERM')
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch {
    // ignore cleanup errors on Windows file lock
  }
}

process.exit(exitCode)
