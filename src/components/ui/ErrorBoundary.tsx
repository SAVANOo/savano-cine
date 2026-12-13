import { Component, type ErrorInfo, type ReactNode } from 'react'
import { trackEvent } from '../../domain/telemetry'

type ErrorBoundaryProps = {
  children: ReactNode
  /** Optional key: when it changes, a crashed panel is allowed to render again. */
  resetKey?: string | number
  /** Compact variant for a single panel instead of the whole app. */
  panel?: boolean
  title?: string
}

type ErrorBoundaryState = {
  hasError: boolean
  attempts: number
  resetKey?: string | number
}

function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 240)
  return String(error || 'erro desconhecido').slice(0, 240)
}

/** Prevents raw React/framework error stacks from leaking and reports a sanitized event. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, attempts: 0 }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (state.resetKey !== props.resetKey) {
      return { resetKey: props.resetKey, hasError: false, attempts: 0 }
    }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    trackEvent('interaction', 'error_boundary', {
      status: 'error',
      targetId: this.props.title || (this.props.panel ? 'panel' : 'app'),
      meta: {
        message: describeError(error),
        componentStack: String(info?.componentStack || '').slice(0, 1600),
        panel: Boolean(this.props.panel),
      },
    })
  }

  private retry = () => {
    if (this.state.attempts >= 2) {
      this.goHome()
      return
    }
    this.setState((prev) => ({ hasError: false, attempts: prev.attempts + 1 }))
  }

  private goHome = () => {
    try {
      window.location.assign('/')
    } catch {
      window.location.reload()
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children

    if (this.props.panel) {
      return (
        <div className="rounded-[var(--sc-radius-lg)] border border-red-500/30 bg-red-500/5 p-6 text-center">
          <h2 className="m-0 text-base font-bold text-[var(--sc-text-primary)]">
            {this.props.title || 'Este painel não pôde ser exibido'}
          </h2>
          <p className="mx-auto mt-1.5 mb-0 max-w-md text-xs text-[var(--sc-text-secondary)]">
            O erro foi registrado no diagnóstico. Você pode tentar de novo sem recarregar o app inteiro.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.retry}
              className="min-h-10 rounded-lg bg-[var(--sc-accent)] px-4 py-2 text-xs font-semibold text-[var(--sc-accent-ink)] cursor-pointer"
            >
              {this.state.attempts >= 2 ? 'Voltar ao início' : 'Tentar novamente'}
            </button>
            <button
              type="button"
              onClick={this.goHome}
              className="min-h-10 rounded-lg border border-[var(--sc-border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--sc-text-secondary)] cursor-pointer"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#08090d] px-6 text-center text-[#f5f5f7]">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#11131b] p-8 shadow-2xl">
          <h1 className="m-0 text-xl font-bold">Algo deu errado</h1>
          <p className="m-0 text-sm text-[#b4b8c5]">
            O erro foi registrado no diagnóstico. Tente novamente; se continuar, volte ao início para limpar o estado.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={this.retry}
              className="min-h-11 rounded-lg bg-[var(--sc-accent,#f59e0b)] px-5 py-2.5 text-sm font-semibold text-[#090a0d] hover:bg-[var(--sc-accent-hover,#fbbf24)] cursor-pointer"
            >
              {this.state.attempts >= 2 ? 'Voltar ao início' : 'Tentar novamente'}
            </button>
            <button
              type="button"
              onClick={this.goHome}
              className="min-h-11 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#f5f5f7] cursor-pointer"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      </div>
    )
  }
}
