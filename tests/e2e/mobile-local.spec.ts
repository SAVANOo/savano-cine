import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signedSessionCookie } from './session'

/**
 * MC-12 — regressão mobile dedicada (375x812) para o Ciclo 7 "sem PC".
 *
 * Cobre os quatro fluxos que mais quebraram no celular: roteiro por checkpoints, filtro PT-BR
 * dos addons, home sem fonte de vídeo (metadados só) e senha real de perfil.
 */

const DEFAULT_PIN_TOKEN = createHash('sha256').update('savano-cine:4321').digest('hex')
const BASE_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173').origin

function adminCookie(profileId: string) {
  return [
    { name: 'sc_pin_ok', value: DEFAULT_PIN_TOKEN, url: BASE_ORIGIN },
    { name: 'sc_profile_session', value: signedSessionCookie(profileId), url: BASE_ORIGIN },
  ]
}

/** Deterministic profile list so the mobile gate/switcher never depends on a flaky cold fetch. */
async function mockProfiles(page: import('@playwright/test').Page, extra: Array<Record<string, unknown>> = []) {
  const profiles = [
    { id: 'profile-admin', name: 'Admin', avatarKey: 'cartman', isAdmin: true, hasPassword: false, watchedCount: 0 },
    { id: 'profile-family', name: 'Convidado', avatarKey: 'mabel', isAdmin: false, hasPassword: false, watchedCount: 0 },
    ...extra,
  ]
  await page.route(/\/api\/profiles(\?.*)?$/, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(profiles) })
  })
}

async function resolveAdminProfileId(request: import('@playwright/test').APIRequestContext): Promise<string> {
  const res = await request.get('/api/profiles').catch(() => null)
  const profiles = res && res.ok() ? ((await res.json().catch(() => [])) as Array<{ id: string; isAdmin?: boolean }>) : []
  return profiles.find((profile) => profile.isAdmin)?.id || profiles[0]?.id || 'profile-admin'
}

test.describe('Savano Cine - Mobile 375x812 (modo sem PC)', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('Roteiro mostra checkpoints do estado e aviso do túnel sem overflow', async ({ page, context, request }) => {
    const adminProfileId = await resolveAdminProfileId(request)
    await context.addCookies(adminCookie(adminProfileId))
    await page.goto('/')
    await expect(page.getByRole('button', { name: /Mais informações/i }).first()).toBeVisible({ timeout: 15000 })

    const menuButton = page.getByRole('button', { name: 'Abrir menu' })
    if (await menuButton.isVisible().catch(() => false)) await menuButton.click()
    await page.getByRole('button', { name: /Como desbloquear recursos/i }).click()

    const dialog = page.getByRole('dialog', { name: /Como desbloquear os recursos/i })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText(/1\. Addons/i)).toBeVisible()
    await expect(dialog.getByText(/3\./i).first()).toBeVisible()
    await expect(dialog.getByText(/6\. Túnel e PIN/i)).toBeVisible()
    await expect(dialog.getByText(/Concluído|Pendente/).first()).toBeVisible()
    await expect(dialog.getByText(/CINE_ACCESS_PIN/i)).toBeVisible()

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(overflow).toBe(false)
  })

  test('Filtro PT-BR do gerenciador de addons não derruba a tela', async ({ page, context, request }) => {
    const adminProfileId = await resolveAdminProfileId(request)
    await context.addCookies(adminCookie(adminProfileId))
    await page.route('**/api/addons', async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'org.mobile.meta',
            name: 'Catálogo Mobile',
            enabled: true,
            resolvedLanguage: 'pt-br',
            catalogs: [{ type: 'movie', id: 'top' }],
            resources: ['catalog', 'meta'],
          },
          {
            id: 'org.mobile.multi',
            name: 'Catálogo Multi',
            enabled: true,
            resolvedLanguage: 'multi',
            catalogs: [{ type: 'series', id: 'top' }],
            resources: ['catalog', 'meta'],
          },
        ]),
      })
    })

    await mockProfiles(page)
    await page.goto('/')
    const menuButton = page.getByRole('button', { name: 'Abrir menu' })
    if (await menuButton.isVisible().catch(() => false)) await menuButton.click()
    await page.getByRole('button', { name: 'Acervo Online', exact: true }).click()
    await page.getByRole('button', { name: /Gerenciar \/ Adicionar Addons/i }).click()
    await expect(page.getByRole('heading', { name: /Adicionar & Gerenciar Addons/i })).toBeVisible()

    await page.getByRole('button', { name: /^PT-BR \(1\)$/ }).click()
    await expect(page.getByText('Catálogo Mobile')).toBeVisible()
    await expect(page.getByText('Catálogo Multi')).toHaveCount(0)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(overflow).toBe(false)
  })

  test('Home sem fonte de vídeo usa o hero dos addons com badge Sem fonte', async ({ page, context, request }) => {
    const adminProfileId = await resolveAdminProfileId(request)
    await context.addCookies(adminCookie(adminProfileId))
    await page.route('**/api/library**', async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    })
    await page.route(/\/api\/addons(\?.*)?$/, async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'org.mobile.meta',
            name: 'Catálogo Mobile',
            enabled: true,
            resolvedLanguage: 'pt-br',
            catalogs: [
              { type: 'movie', id: 'top' },
              { type: 'series', id: 'top' },
            ],
            resources: ['catalog', 'meta'],
          },
        ]),
      })
    })
    await page.route(/\/api\/addons\/org\.mobile\.meta\/catalog.*/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          metas: [
            {
              id: 'mobile-filme-teste',
              type: 'movie',
              name: 'Filme Teste Mobile',
              poster: '/test-poster.png',
              releaseInfo: '2024',
              description: 'Sinopse de teste do acervo online.',
            },
            {
              id: 'mobile-serie-teste',
              type: 'series',
              name: 'Série Teste Mobile',
              poster: '/test-poster.png',
              releaseInfo: '2023',
            },
          ],
        }),
      })
    })

    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Filme Teste Mobile' })).toBeVisible({ timeout: 20000 })
    await expect(page.getByText(/Instale uma fonte de vídeo/i).first()).toBeVisible()
    await expect(page.getByText('Sem fonte').first()).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(overflow).toBe(false)
  })

  test('Senha de perfil real: errada bloqueia, certa entra no perfil', async ({ page, context, request }) => {
    const profileId = `profile-e2e-mobile-${Date.now()}`
    const adminProfileId = await resolveAdminProfileId(request)
    const headers = {
      Cookie: `sc_pin_ok=${DEFAULT_PIN_TOKEN}; sc_profile_session=${signedSessionCookie(adminProfileId)}`,
    }
    try {
      const created = await request.post('/api/profiles', {
        headers,
        data: { id: profileId, name: 'Mobile Protegido', avatarKey: 'savino', password: 'senha-mobile' },
      })
      expect(created.ok()).toBeTruthy()
      expect(((await created.json()) as { hasPassword?: boolean }).hasPassword).toBe(true)

      await context.clearCookies()
      await context.addCookies(adminCookie(adminProfileId))
      await mockProfiles(page, [
        { id: profileId, name: 'Mobile Protegido', avatarKey: 'savino', isAdmin: false, hasPassword: true, watchedCount: 0 },
      ])
      await page.goto('/')
      await expect(page.getByRole('button', { name: /Mais informações/i }).first()).toBeVisible({ timeout: 20000 })

      const menuButton = page.getByRole('button', { name: 'Abrir menu' })
      if (await menuButton.isVisible().catch(() => false)) await menuButton.click()
      await page.getByRole('button', { name: /Trocar perfil/i }).click()
      await page.getByRole('button', { name: /Mobile Protegido/i }).click()

      const unlock = page.getByRole('dialog', { name: /Desbloquear perfil Mobile Protegido/i })
      await expect(unlock).toBeVisible()

      await unlock.locator('input[type="password"]').fill('senha-errada')
      await unlock.getByRole('button', { name: /^Desbloquear$/ }).click()
      await expect(unlock.getByText(/incorret/i)).toBeVisible({ timeout: 10000 })

      await unlock.locator('input[type="password"]').fill('senha-mobile')
      await unlock.getByRole('button', { name: /^Desbloquear$/ }).click()
      await expect(page.getByRole('dialog', { name: /Desbloquear perfil Mobile Protegido/i })).toBeHidden({ timeout: 15000 })
      await expect(page.getByRole('button', { name: /Mobile Protegido/i }).first()).toBeVisible({ timeout: 15000 })
    } finally {
      await request.delete(`/api/profiles/${encodeURIComponent(profileId)}`, { headers }).catch(() => undefined)
    }
  })
})
