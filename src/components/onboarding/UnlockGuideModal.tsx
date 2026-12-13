import { AlertCircle, Check, CheckCircle2, Copy, Globe, KeyRound, Loader2, Puzzle, Server, Subtitles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { trackEvent } from '../../domain/telemetry'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

type UnlockGuideModalProps = {
  open: boolean
  onClose: () => void
  onOpenAddons: () => void
  onOpenPreferences: () => void
  addonCount: number
  hasStreamSource?: boolean
  hasLocalMedia?: boolean
  hasProfileProtection?: boolean
  isAdmin?: boolean
  localMode?: boolean
  serverUrl?: string
}

type KeyStatus = { configured: boolean; source: 'app' | 'env' | 'none' }

const KEY_ROWS: Array<{ id: 'tmdb_api_key' | 'opensubtitles_api_key' | 'opensubtitles_user_agent'; label: string; placeholder: string }> = [
  { id: 'tmdb_api_key', label: 'TMDB', placeholder: 'API Key (v3 auth)' },
  { id: 'opensubtitles_api_key', label: 'OpenSubtitles', placeholder: 'API Key do OpenSubtitles' },
  { id: 'opensubtitles_user_agent', label: 'OpenSubtitles UA', placeholder: 'SavanoCine/2.5 (+seu-email)' },
]

/**
 * In-app "roteiro" with live checkpoints and BYOK configuration.
 * Mobile-first: never asks for `.env` or keyboard shortcuts when running on a phone.
 */
export function UnlockGuideModal({
  open,
  onClose,
  onOpenAddons,
  onOpenPreferences,
  addonCount,
  hasStreamSource = false,
  hasLocalMedia = false,
  hasProfileProtection = false,
  isAdmin = false,
  localMode = false,
  serverUrl,
}: UnlockGuideModalProps) {
  const [copiedKey, setCopiedKey] = useState<'server' | ''>('')
  const [keys, setKeys] = useState<Record<string, KeyStatus> | null>(null)
  const [keyValues, setKeyValues] = useState<Record<string, string>>({})
  const [savingKeys, setSavingKeys] = useState(false)
  const [keyNotice, setKeyNotice] = useState('')
  const [keyError, setKeyError] = useState('')

  const canConfigureKeys = isAdmin && !localMode
  const keysDone = localMode || Boolean(keys?.tmdb_api_key?.configured && keys?.opensubtitles_api_key?.configured)

  useEffect(() => {
    if (open) trackEvent('flow', 'guide_step_view', { targetId: 'guide', view: 'guide' })
  }, [open])

  useEffect(() => {
    if (!open || !canConfigureKeys) return
    let active = true
    fetch('/api/config/keys/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { keys?: Record<string, KeyStatus> } | null) => {
        if (active) setKeys(data?.keys ?? null)
      })
      .catch(() => {
        if (active) setKeys(null)
      })
    return () => {
      active = false
    }
  }, [open, canConfigureKeys])

  async function copy(value: string) {
    try {
      await navigator.clipboard?.writeText(value)
      setCopiedKey('server')
      window.setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      setCopiedKey('')
    }
  }

  async function saveKeys() {
    setSavingKeys(true)
    setKeyError('')
    setKeyNotice('')
    try {
      const res = await fetch('/api/config/keys', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(keyValues),
      })
      const data = (await res.json().catch(() => null)) as { keys?: Record<string, KeyStatus>; error?: string } | null
      if (!res.ok) {
        setKeyError(data?.error || 'Não foi possível salvar as chaves.')
        return
      }
      setKeys(data?.keys ?? null)
      setKeyValues({})
      setKeyNotice('Chaves salvas neste servidor.')
      trackEvent('interaction', 'key_save_result', { status: 'ok', targetId: 'keys' })
    } catch {
      setKeyError('Falha de rede ao salvar as chaves.')
    } finally {
      setSavingKeys(false)
    }
  }

  async function clearKey(id: string) {
    setKeyError('')
    try {
      const res = await fetch(`/api/config/keys/${id}`, { method: 'DELETE' })
      const data = (await res.json().catch(() => null)) as { keys?: Record<string, KeyStatus> } | null
      if (res.ok) {
        setKeys(data?.keys ?? null)
        setKeyNotice('Chave removida.')
      }
    } catch {
      setKeyError('Falha ao remover a chave.')
    }
  }

  const stepDone = (done: boolean) =>
    done ? (
      <Badge tone="accent">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Concluído
      </Badge>
    ) : (
      <Badge tone="neutral">Pendente</Badge>
    )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Como desbloquear os recursos"
      subtitle={localMode ? 'Roteiro no próprio celular, sem PC' : 'Roteiro rápido para quem só instalou o app'}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3 text-sm">
        <section
          className={`rounded-[var(--sc-radius-md)] border p-3.5 ${
            addonCount > 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <Puzzle className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              1. Addons (catálogo, fontes e legendas)
            </strong>
            {stepDone(addonCount > 0 && hasStreamSource)}
          </div>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            {addonCount === 0
              ? 'Sem addons o app não encontra títulos online. Abra a lista curada e instale os recomendados.'
              : hasStreamSource
                ? 'Catálogo e ao menos uma fonte de vídeo instalados. Abra um título para ver as fontes.'
                : 'Os addons de catálogo já acham títulos, mas ainda não há uma fonte de vídeo. Instale uma fonte (HTTP de preferência) para poder assistir.'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={onOpenAddons}>
              <Puzzle className="h-3.5 w-3.5" />
              Abrir lista de addons
            </Button>
          </div>
        </section>

        <section
          className={`rounded-[var(--sc-radius-md)] border p-3.5 ${
            keysDone && !localMode ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <Subtitles className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              2. Legendas, áudio e conforto
            </strong>
            <Badge tone="accent">Sempre disponível</Badge>
          </div>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            Dentro do player, o botão <strong>Idioma e legendas</strong> escolhe faixa de áudio, legenda embutida ou de
            addon, tamanho, altura e atraso. Em <strong>Preferências</strong> você fixa dublado/legendado, escala,
            densidade e atalhos (no celular, os atalhos de teclado ficam ocultos).
          </p>
          <div className="mt-2.5">
            <Button variant="secondary" size="sm" onClick={onOpenPreferences}>
              <Subtitles className="h-3.5 w-3.5" />
              Abrir preferências do perfil
            </Button>
          </div>
        </section>

        <section
          className={`rounded-[var(--sc-radius-md)] border p-3.5 ${
            hasLocalMedia ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <Server className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              3. {localMode ? 'Seu acervo neste aparelho' : 'Onde fica o seu acervo (PC / HD externo)'}
            </strong>
            {stepDone(hasLocalMedia)}
          </div>
          {localMode ? (
            <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
              No <strong>Acervo Local</strong>, toque em <strong>Escanear vídeos do aparelho</strong> para ler a galeria,
              ou em <strong>Escolher pasta do celular</strong> para autorizar uma pasta específica. Legendas
              <code className="sc-mono"> .srt/.vtt</code> ao lado do vídeo entram automaticamente.
            </p>
          ) : (
            <>
              <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
                Filmes e séries locais são servidos pela máquina que roda o Savano Cine. No celular/TV, conecte no
                mesmo Wi-Fi usando o endereço mostrado no app desktop.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void copy(serverUrl || 'http://127.0.0.1:4174')}>
                  {copiedKey === 'server' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'server' ? 'Copiado' : 'Copiar endereço'}
                </Button>
              </div>
            </>
          )}
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <KeyRound className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              4. Chaves opcionais (TMDB e OpenSubtitles)
            </strong>
            {localMode ? <Badge tone="neutral">Não se aplica no modo local</Badge> : stepDone(keysDone)}
          </div>

          {localMode ? (
            <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
              No modo local o app usa os addons instalados (catálogo e legendas). Chaves TMDB/OpenSubtitles são usadas
              pelo servidor no PC; quando você conectar a um servidor/túnel, poderá colá-las aqui.
            </p>
          ) : !isAdmin ? (
            <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
              Peça ao perfil administrador para configurar as chaves neste servidor. Elas ficam salvas de forma
              mascarada e criptografada.
            </p>
          ) : (
            <>
              <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
                Cole a chave e salve aqui mesmo — sem editar arquivo. O valor não é devolvido depois de salvo.
              </p>
              <div className="mt-2.5 space-y-2">
                {KEY_ROWS.map((row) => {
                  const status = keys?.[row.id]
                  return (
                    <label key={row.id} className="block text-[11px] font-semibold text-[var(--sc-text-secondary)]">
                      <span className="flex items-center justify-between gap-2">
                        <span>{row.label}</span>
                        {status?.configured ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> {status.source === 'env' ? 'no .env' : 'salva'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--sc-text-muted)]">
                            <AlertCircle className="h-3 w-3" /> não configurada
                          </span>
                        )}
                      </span>
                      <div className="mt-1 flex gap-2">
                        <input
                          type="password"
                          value={keyValues[row.id] || ''}
                          onChange={(event) => setKeyValues((prev) => ({ ...prev, [row.id]: event.target.value }))}
                          placeholder={status?.configured ? 'Configurada (digite para substituir)' : row.placeholder}
                          autoComplete="off"
                          className="h-9 min-w-0 flex-1 rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-3 text-xs text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)] focus:border-[var(--sc-accent)] focus:outline-none"
                        />
                        {status?.configured && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => void clearKey(row.id)}>
                            Remover
                          </Button>
                        )}
                      </div>
                    </label>
                  )
                })}
              </div>
              {keyError && <p className="m-0 mt-2 text-xs text-red-400">{keyError}</p>}
              {keyNotice && <p className="m-0 mt-2 text-xs text-emerald-400">{keyNotice}</p>}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingKeys || Object.values(keyValues).every((v) => !v.trim())}
                  onClick={() => void saveKeys()}
                >
                  {savingKeys ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                  {savingKeys ? 'Salvando...' : 'Salvar chaves'}
                </Button>
                <a
                  href="https://www.themoviedb.org/settings/api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-[var(--sc-accent-text)] underline-offset-2 hover:underline"
                >
                  <Globe className="mr-1 inline h-3 w-3" /> Obter TMDB
                </a>
                <a
                  href="https://www.opensubtitles.com/en/consumers"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-[var(--sc-accent-text)] underline-offset-2 hover:underline"
                >
                  <Globe className="mr-1 inline h-3 w-3" /> Obter OpenSubtitles
                </a>
              </div>
            </>
          )}
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <KeyRound className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              5. Proteção dos perfis
            </strong>
            {stepDone(hasProfileProtection)}
          </div>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            A senha do perfil é definida ao criar/editar o perfil (opcional) e é validada pelo servidor. O PIN
            <code className="sc-mono"> 4321</code> não é mais necessário no celular: ele existe apenas como proteção
            opcional do servidor quando você abre um túnel público.
          </p>
          <div className="mt-2.5">
            <Button variant="secondary" size="sm" onClick={onOpenPreferences}>
              <KeyRound className="h-3.5 w-3.5" />
              Abrir preferências do perfil
            </Button>
          </div>
        </section>

        <div className="flex justify-end pt-1">
          <Button variant="primary" onClick={onClose}>
            Entendi
          </Button>
        </div>
      </div>
    </Modal>
  )
}
