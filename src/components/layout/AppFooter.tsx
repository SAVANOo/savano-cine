import type { MediaSource } from '../../domain/catalog'

type AppFooterProps = {
  sources: MediaSource[]
  version: string
}

/** Rodape funcional (FC-5): versao, estado real das fontes e atalhos de teclado verificados. */
export function AppFooter({ sources, version }: AppFooterProps) {
  const online = sources.filter((source) => source.status === 'online').length
  const allOnline = sources.length > 0 && online === sources.length

  return (
    <footer
      className="mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-4 py-3 text-xs text-[var(--sc-text-secondary)]"
      aria-label="Rodapé"
    >
      <div className="flex items-baseline gap-2.5">
        <strong className="font-[family-name:var(--sc-font-display)] text-sm text-[var(--sc-text-primary)]">Savano Cine</strong>
        <span className="font-mono tabular-nums text-[var(--sc-text-muted)]">v{version}</span>
      </div>

      <p className="flex items-center gap-2" role="status">
        <span
          aria-hidden="true"
          className={`inline-block size-2 rounded-full ${allOnline ? 'bg-[var(--sc-success)]' : 'bg-[var(--sc-accent)]'}`}
        />
        Fontes de mídia ·{' '}
        <span className="font-mono tabular-nums">
          {online}/{sources.length}
        </span>{' '}
        online
      </p>

      <ul className="hidden flex-wrap items-center gap-x-4 gap-y-1.5 pointer-coarse:hidden sm:flex" aria-label="Atalhos de teclado">
        <li><kbd className="rounded-md border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] px-1.5 py-0.5 font-mono">/</kbd> Buscar</li>
        <li><kbd className="rounded-md border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] px-1.5 py-0.5 font-mono">Ctrl K</kbd> Comandos</li>
        <li><kbd className="rounded-md border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] px-1.5 py-0.5 font-mono">F</kbd> Tela cheia no player</li>
      </ul>
    </footer>
  )
}