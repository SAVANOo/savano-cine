import { createHash } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { signedSessionCookie } from './session'

const DEFAULT_PIN_TOKEN = createHash('sha256').update('savano-cine:4321').digest('hex')
const BASE_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173').origin

const THEMES = ['dark', 'light', 'momolada'] as const
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

test.describe('Savano Cine - Acessibilidade (WCAG 2.2 AA)', () => {
  test.beforeEach(async ({ context, request }) => {
    const res = await request.get('/api/profiles').catch(() => null)
    const profiles = res && res.ok() ? ((await res.json().catch(() => [])) as Array<{ id: string; isAdmin?: boolean }>) : []
    const profileId = profiles.find((p) => p.isAdmin)?.id || profiles[0]?.id || 'profile-admin'
    await context.addCookies([
      { name: 'sc_pin_ok', value: DEFAULT_PIN_TOKEN, url: BASE_ORIGIN },
      { name: 'sc_profile_session', value: signedSessionCookie(profileId), url: BASE_ORIGIN },
    ])
  })

  for (const theme of THEMES) {
    test(`Home sem violacoes no tema ${theme} (desktop)`, async ({ page }) => {
      await page.addInitScript((value) => window.localStorage.setItem('sc_theme', value), theme)
      await page.goto('/')
      await expect(page.getByText(/Recomendados para/)).toBeVisible({ timeout: 20000 })

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations).toEqual([])
    })
  }

  test('Home sem violacoes em 375x812 (mobile)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await expect(page.getByText(/Recomendados para/)).toBeVisible({ timeout: 20000 })

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(results.violations).toEqual([])
  })
})
