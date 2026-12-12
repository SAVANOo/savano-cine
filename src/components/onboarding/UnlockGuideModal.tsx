import { Check, Copy, KeyRound, Puzzle, Server, Subtitles } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

type UnlockGuideModalProps = {
  open: boolean
  onClose: () => void
  onOpenAddons: () => void
  onOpenPreferences: () => void
  addonCount: number
  serverUrl?: string
}

const ENV_SNIPPET = `# .env na máquina que roda o servidor
TMDB_API_KEY=cole_sua_chave_aqui
OPENSUBTITLES_API_KEY=cole_sua_chave_aqui
OPENSUBTITLES_USER_AGENT=SavanoCine/2.3 (+seu-email)`

/**
 * In-app "roteiro" for users who only installed the app: explains what is available
 * out of the box and how to unlock the optional extras without reading the repository.
 */
export function UnlockGuideModal({
  open,
  onClose,
  onOpenAddons,
  onOpenPreferences,
  addonCount,
  serverUrl,
}: UnlockGuideModalProps) {
  const [copiedKey, setCopiedKey] = useState<'env' | 'pin' | 'server' | ''>('')

  async function copy(value: string, key: 'env' | 'pin' | 'server') {
    try {
      await navigator.clipboard?.writeText(value)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      setCopiedKey('')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Como desbloquear os recursos"
      subtitle="Roteiro rápido para quem só instalou o app"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3 text-sm">
        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
              <Puzzle className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
              1. Addons (catálogos, fontes e legendas)
            </strong>
            <Badge tone={addonCount > 0 ? 'accent' : 'neutral'}>
              {addonCount > 0 ? `${addonCount} instalado(s)` : 'Nenhum ainda'}
            </Badge>
          </div>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            Sem addons o app não encontra títulos online. Abra a lista curada e clique em{' '}
            <strong>Instalar recomendados</strong> — leva menos de um minuto e você pode remover depois.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={onOpenAddons}>
              <Puzzle className="h-3.5 w-3.5" />
              Abrir lista de addons
            </Button>
          </div>
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
            <Subtitles className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
            2. Legendas, áudio e conforto
          </strong>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            Dentro do player: botão <strong>Idioma e legendas</strong> (ou a tecla <kbd className="sc-mono">C</kbd>)
            escolhe faixa de áudio, legenda embutida, legenda de addon, tamanho, altura e atraso.
            Em <strong>Preferências</strong> dá para fixar dublado/legendado, escala do vídeo, densidade dos cards
            e atalhos de teclado.
          </p>
          <div className="mt-2.5">
            <Button variant="secondary" size="sm" onClick={onOpenPreferences}>
              <Subtitles className="h-3.5 w-3.5" />
              Abrir preferências do perfil
            </Button>
          </div>
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
            <Server className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
            3. Onde fica o seu acervo (PC / HD externo)
          </strong>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            Filmes e séries locais são servidos pela máquina que roda o Savano Cine. No celular/TV, conecte no
            mesmo Wi-Fi usando o endereço mostrado no app desktop (ex.:{' '}
            <code className="sc-mono">{serverUrl || 'http://192.168.0.10:4174'}</code>).
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copy(serverUrl || 'http://127.0.0.1:4174', 'server')}
            >
              {copiedKey === 'server' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'server' ? 'Copiado' : 'Copiar endereço'}
            </Button>
          </div>
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
            <KeyRound className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
            4. Chaves opcionais (TMDB e OpenSubtitles)
          </strong>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            São gratuitas, mas exigem conta própria e ficam <strong>na máquina do servidor</strong> (arquivo{' '}
            <code className="sc-mono">.env</code>), nunca no app. Com elas aparecem a nota por episódio e o
            download de legendas. O passo a passo completo está em{' '}
            <code className="sc-mono">docs/operacao.md</code> (§4.1).
          </p>
          <ol className="mt-2 mb-0 list-decimal space-y-1 pl-5 text-xs text-[var(--sc-text-secondary)]">
            <li>
              <strong>TMDB</strong>: themoviedb.org → Configurações → API → <em>API Key (v3 auth)</em>.
            </li>
            <li>
              <strong>OpenSubtitles</strong>: opensubtitles.com → Configurações → API consumers → registrar app.
            </li>
            <li>Cole no <code className="sc-mono">.env</code> e reinicie o servidor.</li>
          </ol>
          <div className="mt-2.5">
            <Button variant="secondary" size="sm" onClick={() => void copy(ENV_SNIPPET, 'env')}>
              {copiedKey === 'env' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'env' ? 'Snippet copiado' : 'Copiar snippet do .env'}
            </Button>
          </div>
        </section>

        <section className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="flex items-center gap-2 text-[var(--sc-text-primary)]">
            <KeyRound className="h-4 w-4 text-[var(--sc-accent-text)]" aria-hidden="true" />
            5. PIN de acesso
          </strong>
          <p className="m-0 mt-1.5 text-xs text-[var(--sc-text-secondary)]">
            A interface pede um PIN na primeira abertura (padrão <code className="sc-mono">4321</code>). Para
            trocar, defina <code className="sc-mono">CINE_ACCESS_PIN</code> na máquina do servidor; use{' '}
            <code className="sc-mono">off</code> para desativar em redes confiáveis.
          </p>
          <div className="mt-2.5">
            <Button variant="secondary" size="sm" onClick={() => void copy('CINE_ACCESS_PIN=4321', 'pin')}>
              {copiedKey === 'pin' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'pin' ? 'Copiado' : 'Copiar variável do PIN'}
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
