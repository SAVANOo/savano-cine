import { Compass, Home } from 'lucide-react'
import { Button } from '../ui/Button'

type NotFoundViewProps = {
  onGoHome: () => void
}

/** Friendly fallback for unknown routes/deep-links with a clear path back home. */
export function NotFoundView({ onGoHome }: NotFoundViewProps) {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[var(--sc-bg-canvas)] px-6 text-center text-[var(--sc-text-primary)]"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)]">
        <Compass className="h-7 w-7 text-[var(--sc-accent-text)]" aria-hidden="true" />
      </div>
      <div className="max-w-md space-y-2">
        <p className="sc-mono m-0 text-xs font-bold tracking-[0.3em] text-[var(--sc-accent-text)]">ERRO 404</p>
        <h1 className="m-0 text-2xl font-bold">Esta cena não está no rolo</h1>
        <p className="m-0 text-sm text-[var(--sc-text-secondary)]">
          O endereço acessado não existe ou foi movido. Volte para a Home para continuar assistindo.
        </p>
      </div>
      <Button variant="primary" size="md" onClick={onGoHome}>
        <Home className="h-4 w-4" aria-hidden="true" />
        Voltar para o Início
      </Button>
    </main>
  )
}
