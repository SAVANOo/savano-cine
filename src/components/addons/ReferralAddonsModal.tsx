import { Check, Download, Globe, Puzzle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { StremioAddonDescriptor } from '../../domain/sourceAdapter'
import { trackEvent } from '../../domain/telemetry'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { fetchWithTimeout } from '../../domain/http'

export type ReferralAddon = {
  id: string
  name: string
  manifestUrl: string
  category: 'metadata' | 'subtitles' | 'stream'
  language: 'pt-br' | 'multi' | 'en' | 'es'
  description: string
  default: boolean
}

type ReferralFeed = {
  version: number
  updatedAt: string | null
  addons: ReferralAddon[]
  source: 'local' | 'local-fallback' | 'remote' | 'empty'
}

type ReferralAddonsModalProps = {
  open: boolean
  installed: StremioAddonDescriptor[]
  onClose: () => void
  onInstalled: () => void | Promise<void>
}

const CATEGORY_LABELS: Record<ReferralAddon['category'], string> = {
  metadata: 'Catálogos e metadados',
  subtitles: 'Legendas',
  stream: 'Fontes de vídeo',
}

const LANGUAGE_LABELS: Record<ReferralAddon['language'], string> = {
  'pt-br': 'PT-BR',
  multi: 'Multi',
  en: 'Inglês',
  es: 'Espanhol',
}

/** Curated addon list served by the API (local file or `CINE_ADDONS_FEED_URL`) with 1-click install. */
export function ReferralAddonsModal({ open, installed, onClose, onInstalled }: ReferralAddonsModalProps) {
  const [feed, setFeed] = useState<ReferralFeed | null>(null)
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [notice, setNotice] = useState('')
  const loading = open && !loadedOnce

  useEffect(() => {
    if (!open) return
    let active = true
    fetchWithTimeout('/api/addons/referencia')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReferralFeed | null) => {
        if (active) setFeed(data)
      })
      .catch(() => {
        if (active) setFeed(null)
      })
      .finally(() => {
        if (active) setLoadedOnce(true)
      })
    return () => {
      active = false
    }
  }, [open])

  const installedUrls = useMemo(
    () => new Set(installed.map((item) => (item.manifestUrl || '').trim().toLowerCase())),
    [installed],
  )

  const grouped = useMemo(() => {
    const addons = feed?.addons ?? []
    return (['metadata', 'subtitles', 'stream'] as const)
      .map((category) => ({ category, items: addons.filter((a) => a.category === category) }))
      .filter((group) => group.items.length > 0)
  }, [feed])

  const missingDefaults = useMemo(
    () => (feed?.addons ?? []).filter((a) => a.default && !installedUrls.has(a.manifestUrl.toLowerCase())),
    [feed, installedUrls],
  )

  async function installMany(items: ReferralAddon[]) {
    if (items.length === 0) {
      setNotice('Todos os addons recomendados já estão instalados.')
      return
    }
    setInstalling(true)
    setNotice('')
    let ok = 0
    for (const item of items) {
      try {
        const res = await fetchWithTimeout('/api/addons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manifestUrl: item.manifestUrl }),
        })
        if (res.ok) ok += 1
      } catch {
        // keep going with the next addon
      }
    }
    setInstalling(false)
    setNotice(`${ok} de ${items.length} addon(s) de referência instalado(s).`)
    trackEvent('flow', 'addon_install_result', {
      status: ok === items.length ? 'ok' : 'error',
      targetId: 'referral',
      meta: { requested: items.length, installed: ok },
    })
    await onInstalled()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Addons de referência"
      subtitle="Lista curada de addons compatíveis com o Savano Cine"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <div className="min-w-0">
            <strong className="block text-[var(--sc-text-primary)]">Começar pela seleção recomendada</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">
              {loading
                ? 'Carregando lista...'
                : `${missingDefaults.length} recomendado(s) ainda não instalado(s) · atualizado em ${feed?.updatedAt ?? '—'}`}
            </span>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={loading || installing || missingDefaults.length === 0}
            onClick={() => void installMany(missingDefaults)}
          >
            <Download className="h-3.5 w-3.5" />
            {installing ? 'Instalando...' : 'Instalar recomendados'}
          </Button>
        </div>

        {notice && (
          <p role="status" className="m-0 text-xs font-semibold text-[var(--sc-accent-text)]">
            {notice}
          </p>
        )}

        {!loading && grouped.length === 0 && (
          <p className="m-0 text-xs text-[var(--sc-text-secondary)]">
            Nenhuma lista de referência disponível agora. Você ainda pode instalar addons colando o
            link do <code className="sc-mono">manifest.json</code>.
          </p>
        )}

        {grouped.map((group) => (
          <section key={group.category} className="space-y-2">
            <h3 className="m-0 flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--sc-text-muted)] uppercase">
              <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
              {CATEGORY_LABELS[group.category]}
            </h3>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {group.items.map((addon) => {
                const isInstalled = installedUrls.has(addon.manifestUrl.toLowerCase())
                return (
                  <li
                    key={addon.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-[var(--sc-text-primary)]">{addon.name}</strong>
                        <Badge tone="neutral">{LANGUAGE_LABELS[addon.language]}</Badge>
                        {addon.default && <Badge tone="accent">Recomendado</Badge>}
                      </div>
                      {addon.description && (
                        <p className="m-0 mt-1 text-xs text-[var(--sc-text-secondary)]">{addon.description}</p>
                      )}
                    </div>
                    {isInstalled ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Instalado
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={installing}
                        onClick={() => void installMany([addon])}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Instalar
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        <p className="m-0 text-[11px] text-[var(--sc-text-muted)]">
          Esta lista traz apenas <strong>catálogo e legendas</strong>. Addons são serviços de terceiros:
          o Savano Cine não hospeda conteúdo e não contorna DRM. Ao adicionar fontes de vídeo, use apenas
          conteúdo que você tem direito de acessar. Você pode desativar/remover qualquer addon na aba Addons.
        </p>
      </div>
    </Modal>
  )
}
