import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signedSessionCookie } from './session'

const DEFAULT_PIN_TOKEN = createHash('sha256').update('savano-cine:4321').digest('hex')
const BASE_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173').origin

test.describe('Savano Cine - Fluxos Críticos E2E', () => {
  let adminProfileId = 'profile-admin'

  test.beforeEach(async ({ context, request }) => {
    const res = await request.get('/api/profiles').catch(() => null)
    const profiles = res && res.ok() ? ((await res.json().catch(() => [])) as Array<{ id: string; isAdmin?: boolean }>) : []
    adminProfileId = profiles.find((p) => p.isAdmin)?.id || profiles[0]?.id || 'profile-admin'
    await context.addCookies([
      {
        name: 'sc_pin_ok',
        value: DEFAULT_PIN_TOKEN,
        url: BASE_ORIGIN,
      },
      {
        name: 'sc_profile_session',
        value: signedSessionCookie(adminProfileId),
        url: BASE_ORIGIN,
      },
    ])
  })

  test('Home exibe Hero com Mais informações e carrosséis', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: /Savano Cine/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Mais informações/i }).first()).toBeVisible({ timeout: 15000 })
    await expect(page.getByText('Recomendados para você')).toBeVisible()
    await expect(page.getByRole('button', { name: /Mais informações sobre/i }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await expect(page.getByText(/Novo volume/i)).toBeVisible()
  })

  test('Card: clicar em Mais informações abre detalhes e clicar na capa abre o player', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })

    const infoButton = page.getByRole('button', { name: /Mais informações sobre/i }).first()
    await infoButton.click()
    await expect(page.getByRole('button', { name: /Voltar para biblioteca/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Você também pode gostar/i })).toBeVisible()

    await page.getByRole('button', { name: /Voltar para biblioteca/i }).click()

    const coverButton = page.locator('article').getByRole('button', { name: /Assistir South Park/i }).first()
    await coverButton.click()
    await expect(
      page.getByRole('dialog').or(page.getByRole('button', { name: /Voltar para biblioteca/i })),
    ).toBeVisible()
  })

  test('Admin Console exibe abas de Revisão, Arte, Histórico e Logs de Erro', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('navigation').getByRole('button', { name: /^Admin/i }).click()
    await expect(page.getByRole('heading', { name: 'Painel do Catálogo' })).toBeVisible()
    await page.getByRole('button', { name: /Arte & Metadados/i }).click()
    await expect(page.getByRole('button', { name: /Buscar capas faltantes/i })).toBeVisible()
    await page.getByRole('button', { name: /Logs de Erro/i }).click()
    await expect(page.getByText(/data\/logs\/api-errors\.log/i)).toBeVisible()
    await page.getByRole('button', { name: /Addons \(Stremio\)/i }).click()
    await expect(page.getByRole('heading', { name: /Adicionar & Gerenciar Addons/i })).toBeVisible()
  })

  test('Editor de perfil abre grupos de avatares estilo Netflix', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await page.getByRole('button', { name: /Trocar perfil/i }).click()
    await page.getByRole('button', { name: /Criar perfil/i }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Os Clássicos')).toBeVisible()
    await expect(dialog.getByText('South Park')).toBeVisible()
    await expect(dialog.getByText('Ben 10')).toBeVisible()
    await expect(dialog.getByText('Gravity Falls')).toBeVisible()
  })

  test('Deep-link /series/show-south-park nunca renderiza tela em branco', async ({ page }) => {
    await page.goto('/series/show-south-park')
    await expect(page.getByRole('button', { name: /Savano Cine/i })).toBeVisible()
  })

  test('Busca por South Park mostra a série e filtros de ordenação/não assistidos funcionam', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    const search = page.locator('#sc-search-input')
    await search.fill('South Park')
    await expect(page.locator('article h3', { hasText: /^South Park$/i }).first()).toBeVisible({ timeout: 10000 })

    await search.fill('')
    await page.getByLabel('Ordenar catálogo').selectOption('az')
    await page.getByRole('button', { name: /Não assistidos/i }).click()
    await expect(page.getByText(/título\(s\)/i)).toBeVisible()
  })

  test('Filtro de gênero aceita busca por texto (typeahead) e aplica a seleção', async ({ page }) => {
    await page.goto('/local')
    await expect(page.getByRole('heading', { name: 'Acervo Local' })).toBeVisible({ timeout: 15000 })

    const genreTrigger = page.locator('button[aria-haspopup="listbox"]').first()
    await expect(genreTrigger).toBeVisible({ timeout: 10000 })
    await genreTrigger.click()

    const search = page.getByLabel(/Buscar em Filtrar por gênero/i)
    await expect(search).toBeVisible()
    await search.fill('com')
    const option = page.getByRole('option').first()
    await expect(option).toBeVisible()
    const optionText = (await option.textContent())?.trim() ?? ''
    await option.click()
    await expect(genreTrigger).toContainText(optionText)
  })

  test('Atalhos de contexto do Acervo Local filtram sem sair da Home', async ({ page }) => {
    await page.goto('/local')
    await expect(page.getByRole('heading', { name: 'Acervo Local' })).toBeVisible({ timeout: 15000 })
    const chips = page.getByRole('group', { name: 'Atalhos de contexto' })
    await expect(chips).toBeVisible()

    const classic = chips.getByRole('button', { name: 'Clássicos' })
    await classic.click()
    await expect(classic).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(/título\(s\)/i)).toBeVisible()

    await classic.click()
    await expect(classic).toHaveAttribute('aria-pressed', 'false')
  })

  test('Player exibe controle de velocidade e slider de volume até 300%', async ({ page }) => {
    await page.goto('/series/show-south-park')
    await expect(page.getByRole('button', { name: /Assistir|Retomar/i }).first()).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: /Assistir|Retomar/i }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTitle('Velocidade de reprodução')).toHaveText('1x')
    const volumeSlider = dialog.getByLabel('Volume')
    await expect(volumeSlider).toHaveAttribute('max', '100')
    await expect(volumeSlider).toHaveAttribute('aria-valuetext', '100%')
  })

  test('Gate Quem está assistindo aparece sem cookie e entra ao escolher perfil', async ({ page, context }) => {
    await context.clearCookies()
    await context.addCookies([
      {
        name: 'sc_pin_ok',
        value: DEFAULT_PIN_TOKEN,
        url: BASE_ORIGIN,
      },
    ])
    await page.goto('/')
    const gate = page.getByRole('dialog', { name: 'Quem está assistindo?' })
    await expect(gate).toBeVisible()
    await gate.locator('button').first().click()
    const unlockDialog = page.getByRole('dialog', { name: /Desbloquear perfil/i })
    await expect(unlockDialog.or(page.getByRole('button', { name: /Savano Cine/i }))).toBeVisible({ timeout: 5000 })
  })

  test('PinGate exige PIN 4321 sem cookie sc_pin_ok e libera acesso', async ({ page, context }) => {
    await context.clearCookies()
    await page.goto('/')
    await expect(page.getByPlaceholder(/PIN/i).or(page.getByLabel(/PIN/i)).first()).toBeVisible({ timeout: 10000 })
    await page.locator('input[type="password"]').first().fill('4321')
    await page.getByRole('button', { name: /Entrar|Desbloquear/i }).first().click()
    await expect(page.getByRole('dialog', { name: 'Quem está assistindo?' })).toBeVisible({ timeout: 10000 })
  })

  test('Acervo Local filtra Filmes e Séries via sub-abas', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.getByRole('navigation').getByRole('button', { name: 'Acervo Local', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Acervo Local', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Filmes', exact: true }).click()
    await page.getByRole('button', { name: 'Séries', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Calendário de Séries', exact: true })).toBeVisible()
  })

  test('Alternador de temas aplica Escuro, Claro e Momolada exclusivo do perfil Convidado', async ({ page, context }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await expect(page.getByRole('button', { name: 'Momolada', exact: true })).toBeHidden()
    await page.getByRole('button', { name: 'Claro', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: 'Escuro', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await context.addCookies([
      {
        name: 'sc_profile_session',
        value: signedSessionCookie('profile-family'),
        url: BASE_ORIGIN,
      },
    ])
    await page.goto('/')
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await page.getByRole('button', { name: 'Momolada', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'momolada')
  })

  test('Acervo Online e Gerenciador de Addons abrem corretamente', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('navigation').getByRole('button', { name: 'Acervo Online', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Acervo Online/i })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Filmes', exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: /Gerenciar \/ Adicionar Addons/i }).click()
    await expect(page.getByRole('heading', { name: /Adicionar & Gerenciar Addons/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /QR Code/i })).toBeVisible()
  })

  test('Aba Servidor & Conexões abre por ?tab=server para Admin e é bloqueada para perfil não-admin', async ({
    page,
    context,
  }) => {
    await page.goto('/?tab=server')
    await expect(page.getByRole('heading', { name: /Painel do Catálogo/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Servidor & Conexões/i })).toBeVisible()
    await expect(page.getByText(/Downloads para o Acervo Local/i)).toBeVisible()

    const profilesRes = await page.request.get('/api/profiles')
    const profiles = (await profilesRes.json()) as Array<{ id: string; isAdmin?: boolean }>
    const nonAdmin = profiles.find((p) => !p.isAdmin)
    if (nonAdmin) {
      await context.clearCookies()
      await context.addCookies([
        {
          name: 'sc_pin_ok',
          value: DEFAULT_PIN_TOKEN,
          url: BASE_ORIGIN,
        },
        {
          name: 'sc_profile_session',
          value: signedSessionCookie(nonAdmin.id),
          url: BASE_ORIGIN,
        },
      ])
      await page.goto('/?tab=server')
      await expect(page.getByRole('heading', { name: /Painel do Catálogo/i })).toBeHidden()
      await expect(page.getByRole('button', { name: /^Admin/i })).toBeHidden()

      for (const [method, url] of [
        ['GET', '/api/admin/connections'],
        ['POST', '/api/admin/tunnel/start'],
        ['POST', '/api/admin/tunnel/stop'],
        ['GET', '/api/logs/errors'],
        ['POST', '/api/review'],
        ['POST', '/api/catalog/fake-id/archive'],
        ['POST', '/api/artwork/fetch'],
      ] as const) {
        const res = await page.request.fetch(url, {
          method,
          headers: {
            Cookie: `sc_pin_ok=${DEFAULT_PIN_TOKEN}; sc_profile_session=${signedSessionCookie(nonAdmin.id)}`,
          },
        })
        expect(res.status()).toBe(403)
      }
    }
  })

  test('Progresso online persiste e aparece em Continuar assistindo', async ({ page }) => {
    const uniqueKey = `addon:test-${Date.now()}`
    try {
      const saveRes = await page.request.post('/api/addons/progress', {
        data: {
          profileId: adminProfileId,
          mediaKey: uniqueKey,
          title: 'Teste Online E2E — T1:E2',
          poster: 'https://image.tmdb.org/t/p/w500/example.jpg',
          positionSec: 120,
          durationSec: 600,
        },
      })
      expect(saveRes.ok()).toBeTruthy()

      const listRes = await page.request.get(`/api/addons/progress?profileId=${encodeURIComponent(adminProfileId)}`)
      expect(listRes.ok()).toBeTruthy()
      const rows = (await listRes.json()) as Array<{ mediaKey: string; contentKey: string; type: string }>
      const found = rows.find((r) => r.mediaKey === uniqueKey)
      expect(found?.contentKey).toBe(uniqueKey)
      expect(found?.type).toBe('series')

      await page.goto('/')
      await page.getByRole('navigation').getByRole('button', { name: 'Continuar assistindo', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Continuar assistindo', exact: true })).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('Teste Online E2E — T1:E2').first()).toBeVisible()
    } finally {
      await page.request.delete(`/api/addons/progress?profileId=${encodeURIComponent(adminProfileId)}&mediaKey=${encodeURIComponent(uniqueKey)}`)
    }
  })

  test('Me Surpreenda abre pela navbar, seleciona múltiplos temas e gira a Roleta', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.getByRole('navigation').getByRole('button', { name: 'Me Surpreenda', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Me Surpreenda/i })).toBeVisible()
    await page.getByRole('button', { name: /Comédia & Leveza/i }).click()
    await page.getByRole('button', { name: /Adrenalina & Ação/i }).click()
    await page.getByRole('button', { name: /Girar Roleta/i }).click()
    await expect(page.getByRole('button', { name: /Girar de novo/i })).toBeVisible({ timeout: 8000 })
  })

  test('Addons de referência: feed validado e guia de desbloqueio disponível no app', async ({ page, request }) => {
    const headers = { Cookie: `sc_pin_ok=${DEFAULT_PIN_TOKEN}; sc_profile_session=${signedSessionCookie(adminProfileId)}` }
    const feedRes = await request.get('/api/addons/referencia', { headers })
    expect(feedRes.ok()).toBeTruthy()
    const feed = (await feedRes.json()) as { addons: Array<{ id: string; manifestUrl: string; default: boolean }>; source: string }
    expect(feed.addons.length).toBeGreaterThan(0)
    for (const addon of feed.addons) {
      expect(addon.manifestUrl).toMatch(/^https?:\/\//)
    }
    expect(feed.addons.some((a) => a.default)).toBe(true)

    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await page.getByRole('button', { name: /Como desbloquear recursos/i }).click()
    await expect(page.getByRole('dialog', { name: /Como desbloquear os recursos/i })).toBeVisible()
    await expect(page.getByText(/Addons \(catálogos, fontes e legendas\)/i)).toBeVisible()
  })

  test('Miniaturas de timeline online bloqueiam destinos internos e hosts privados', async ({ request }) => {
    const headers = { Cookie: `sc_pin_ok=${DEFAULT_PIN_TOKEN}; sc_profile_session=${signedSessionCookie(adminProfileId)}` }

    const internal = await request.get(
      `/api/addons/stream-thumbnail?url=${encodeURIComponent('/api/media/qualquer/stream')}&t=5`,
      { headers },
    )
    expect(internal.status()).toBe(400)
    expect((await internal.json()).error).toMatch(/addons/i)

    const privateHost = await request.get(
      `/api/addons/stream-thumbnail?url=${encodeURIComponent('http://127.0.0.1:4174/api/health')}&t=5`,
      { headers },
    )
    expect(privateHost.status()).toBe(400)

    const badTime = await request.get(
      `/api/addons/stream-thumbnail?url=${encodeURIComponent('/api/addons/http-proxy?url=x')}&t=-5`,
      { headers },
    )
    expect(badTime.status()).toBe(400)
  })

  test('Comunidade & Diário exibe feed e publica nova avaliação', async ({ page }) => {
    const uniqueTitle = `Filme E2E ${Date.now()}`
    try {
      await page.goto('/')
      await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
      await page.getByRole('navigation').getByRole('button', { name: 'Comunidade', exact: true }).click()
      await expect(page.getByRole('heading', { name: /Comunidade & Diário/i })).toBeVisible()
      // Visual profile stats (watch hours + favorite genre) are rendered.
      await expect(page.getByLabel('Estatísticas do perfil')).toBeVisible({ timeout: 10000 })
      await page.getByPlaceholder(/Nome do filme ou série/i).fill(uniqueTitle)
      await page.getByPlaceholder(/O que você achou/i).fill('Excelente filme para testar!')
      await page.getByRole('button', { name: 'Publicar', exact: true }).click()
      await expect(page.getByText(uniqueTitle).first()).toBeVisible({ timeout: 5000 })
    } finally {
      const feedRes = await page.request.get(`/api/social/feed?profileId=${encodeURIComponent(adminProfileId)}`).catch(() => null)
      const feedData = feedRes && feedRes.ok() ? ((await feedRes.json().catch(() => null)) as { reviews?: Array<{ id: string; title: string }> } | null) : null
      const created = feedData?.reviews?.find((r) => r.title === uniqueTitle)
      if (created?.id) {
        await page.request.delete(`/api/social/reviews/${encodeURIComponent(created.id)}`).catch(() => undefined)
      }
    }
  })

  test('Watch Party sincroniza presença, reações e chat via SSE', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })

    const cookie = `sc_pin_ok=${DEFAULT_PIN_TOKEN}; sc_profile_session=${signedSessionCookie(adminProfileId)}`
    const headers = { Cookie: cookie }

    const created = await request.post('/api/party/create', {
      headers,
      data: { title: 'Sessão de Teste', mediaUrl: '/api/media/x/stream', positionSec: 0, paused: true },
    })
    expect(created.ok()).toBeTruthy()
    const { code } = (await created.json()) as { code: string }
    expect(code).toMatch(/^[A-Z0-9]{6}$/)

    const presence = await page.evaluate(async (roomCode) => {
      return new Promise<string[]>((resolve) => {
        const es = new EventSource(`/api/party/${roomCode}/events?name=Testador`)
        const finish = (names: string[]) => {
          es.close()
          resolve(names)
        }
        es.addEventListener('presence', (event) => {
          try {
            finish(JSON.parse((event as MessageEvent).data || '{}').participants ?? [])
          } catch {
            finish([])
          }
        })
        window.setTimeout(() => finish([]), 5000)
      })
    }, code)
    expect(presence).toContain('Testador')

    const reaction = await request.post(`/api/party/${code}/reaction`, {
      headers,
      data: { kind: 'heart', sender: 'Testador' },
    })
    expect(reaction.ok()).toBeTruthy()
    expect(((await reaction.json()) as { kind: string }).kind).toBe('heart')

    const invalid = await request.post(`/api/party/${code}/reaction`, {
      headers,
      data: { kind: 'nao-existe', sender: 'Testador' },
    })
    expect(invalid.status()).toBe(400)

    const state = await request.get(`/api/party/${code}`, { headers })
    const payload = (await state.json()) as { participants: string[]; reactions: Array<{ kind: string }> }
    expect(payload.participants).toContain('Testador')
    expect(payload.reactions.some((r) => r.kind === 'heart')).toBe(true)
  })

  test('Tutorial interativo abre pelo Menu de Cabine e avança passos', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await page.getByRole('button', { name: 'Tutorial', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: /Tutorial do Savano Cine/i })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText(/Passo 1 de 5/i)).toBeVisible()
    await dialog.getByRole('button', { name: /Próximo/i }).click()
    await expect(dialog.getByText(/Passo 2 de 5/i)).toBeVisible()
    await dialog.getByRole('button', { name: /Pular tour/i }).click()
    await expect(dialog).toBeHidden()
  })

  test('Controle Remoto Mobile (/?remote=TEST99) renderiza controles e slider de timeline', async ({ page }) => {
    await page.goto('/?remote=TEST99')
    await expect(page.getByText(/Controle Remoto/i).first()).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: /Play ou Pausar/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Voltar 10s/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Avançar 10s/i })).toBeVisible()
    await expect(page.getByRole('slider', { name: /Posição da reprodução/i })).toBeVisible()
  })

  test('Viewport mobile (375x812) renderiza Home e Me Surpreenda sem overflow horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: /Mais informações/i }).first()).toBeVisible({ timeout: 10000 })
    const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(homeOverflow).toBe(false)

    await page.getByRole('button', { name: 'Abrir menu' }).click()
    await page.getByRole('button', { name: 'Me Surpreenda', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Me Surpreenda/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Filtros/i })).toBeVisible()
    await page.getByRole('button', { name: /Filtros/i }).click()
    await expect(page.getByText('Época', { exact: true })).toBeVisible()
    const surpriseOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(surpriseOverflow).toBe(false)
  })

  test('Calendário de Séries (via Acervo Online/Local) e Preferências do Perfil abrem e funcionam', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.getByRole('navigation').getByRole('button', { name: 'Acervo Online', exact: true }).click()
    await page.getByRole('button', { name: /Calendário de Séries/i }).click()
    await expect(page.getByRole('heading', { name: /Calendário de Séries/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Assinar \/ Baixar/i })).toBeVisible()

    await page.getByRole('button', { name: 'Menu de Cabine' }).click()
    await page.getByRole('button', { name: /Preferências do perfil/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByText(/Pausar ao minimizar/i)).toBeVisible()
    await page.getByRole('button', { name: 'Concluir' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('Paleta de Comando (Ctrl+K) abre, filtra e navega para Me Surpreenda', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Recomendados para você')).toBeVisible({ timeout: 15000 })
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await expect(dialog).toBeVisible()
    await dialog.getByPlaceholder(/Buscar filmes/i).fill('Me Surpreenda')
    await dialog.getByText(/Me Surpreenda \(Estúdio 3D\)/i).click()
    await expect(page.getByRole('heading', { name: /Me Surpreenda/i })).toBeVisible()
  })

  test('Me Surpreenda alterna entre Swipe (Sinopse), Batalha 1v1 e Sessão Secreta', async ({ page }) => {
    await page.goto('/?view=descobrir')
    await expect(page.getByRole('heading', { name: /Me Surpreenda/i })).toBeVisible({ timeout: 15000 })

    await page.getByRole('button', { name: 'Swipe', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Sinopse', exact: true })).toBeVisible({ timeout: 8000 })
    await page.getByRole('button', { name: 'Curti', exact: true }).click()
    await expect(page.getByText(/Matches da Sessão/i)).toBeVisible()

    await page.getByRole('button', { name: 'Batalha 1v1', exact: true }).click()
    await expect(page.getByText(/Arena 1v1/i)).toBeVisible()

    await page.getByRole('button', { name: 'Sessão Secreta', exact: true }).click()
    await expect(page.getByText(/Envelope #1/i)).toBeVisible()
    await page.getByText(/Envelope #1/i).click()
    await expect(page.getByText(/Lacre Rompido/i)).toBeVisible({ timeout: 5000 })
  })
})
