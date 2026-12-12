import { Pause, Play, RotateCcw, RotateCw, SkipForward, Smartphone, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SavanoLogo } from '../ui/SavanoLogo'

type RemoteControlViewProps = {
  sessionCode: string
  onExit: () => void
}

function formatRemoteTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/** Mobile-first remote control UI accessed via QR code (/remote?session=CODE) to control the PC/TV player. */
export function RemoteControlView({ sessionCode, onExit }: RemoteControlViewProps) {
  const [state, setState] = useState<{
    title: string
    paused: boolean
    currentTime: number
    duration: number
    poster: string
  }>({
    title: 'Aguardando player...',
    paused: false,
    currentTime: 0,
    duration: 0,
    poster: '',
  })
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true
    const poll = () => {
      fetch(`/api/remote/${encodeURIComponent(sessionCode)}/state`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.title) {
            setState({
              title: data.title,
              paused: Boolean(data.paused),
              currentTime: Number(data.currentTime || 0),
              duration: Number(data.duration || 0),
              poster: typeof data.poster === 'string' ? data.poster : '',
            })
          }
        })
        .catch(() => undefined)
    }
    poll()
    const timer = window.setInterval(poll, 2000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [sessionCode])

  async function sendCommand(action: string, value?: number) {
    setStatus('')
    try {
      const res = await fetch(`/api/remote/${encodeURIComponent(sessionCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, value }),
      })
      if (res.ok) setStatus(`Comando enviado: ${action}`)
    } catch {
      setStatus('Erro ao enviar comando.')
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[var(--sc-bg-canvas)] p-6 text-[var(--sc-text-primary)]">
      <div className="flex w-full max-w-sm items-center justify-between">
        <div className="flex items-center gap-2.5">
          <SavanoLogo size={32} />
          <div>
            <p className="m-0 text-sm font-bold">Controle Remoto</p>
            <p className="sc-tabular m-0 text-[11px] text-[var(--sc-accent-text)]">Sessão {sessionCode}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          aria-label="Fechar controle"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="w-full max-w-sm space-y-6 rounded-[var(--sc-radius-xl)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-6 text-center shadow-[var(--sc-shadow-card)]">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sc-accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--sc-accent-text)]">
            <Smartphone className="h-3.5 w-3.5" />
            Reproduzindo agora
          </span>
          {state.poster && (
            <img
              src={state.poster}
              alt=""
              aria-hidden="true"
              className="mx-auto mt-2 h-40 w-28 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] object-cover shadow-[var(--sc-shadow-card)]"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          )}
          <h1 className="m-0 truncate pt-2 text-lg font-bold text-[var(--sc-text-primary)]">{state.title}</h1>
        </div>

        <div className="space-y-1.5 text-left">
          <input
            type="range"
            aria-label="Posição da reprodução"
            min={0}
            max={Math.max(1, Math.floor(state.duration || 0))}
            value={Math.min(Math.floor(state.currentTime || 0), Math.max(1, Math.floor(state.duration || 0)))}
            disabled={state.duration <= 0}
            onChange={(e) => {
              const targetSec = Number(e.target.value)
              setState((prev) => ({ ...prev, currentTime: targetSec }))
              void sendCommand('seekTo', targetSec)
            }}
            className="h-2 w-full cursor-pointer accent-[var(--sc-accent)] disabled:opacity-40"
          />
          <div className="sc-tabular flex items-center justify-between text-[11px] text-[var(--sc-text-muted)]">
            <span>{formatRemoteTime(state.currentTime)}</span>
            <span>{state.duration > 0 ? formatRemoteTime(state.duration) : '--:--'}</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => void sendCommand('seekBy', -10)}
            aria-label="Voltar 10s"
            className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => void sendCommand('togglePlay')}
            aria-label="Play ou Pausar"
            className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--sc-accent)] text-[var(--sc-accent-ink)] shadow-lg active:scale-95 cursor-pointer"
          >
            {state.paused ? <Play className="h-9 w-9 fill-current" /> : <Pause className="h-9 w-9 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => void sendCommand('seekBy', 10)}
            aria-label="Avançar 10s"
            className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <RotateCw className="h-6 w-6" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => void sendCommand('volumeDelta', -0.2)}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] py-3 text-xs font-semibold text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            Vol -
          </button>
          <button
            type="button"
            onClick={() => void sendCommand('toggleMute')}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] py-3 text-xs font-semibold text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <VolumeX className="h-4 w-4" />
            Mudo
          </button>
          <button
            type="button"
            onClick={() => void sendCommand('volumeDelta', 0.2)}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] py-3 text-xs font-semibold text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            Vol +
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void sendCommand('nextEpisode')}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] py-3 text-xs font-semibold text-[var(--sc-text-primary)] active:scale-95 cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
            Próximo ep.
          </button>
          <button
            type="button"
            onClick={() => void sendCommand('close')}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--sc-radius-md)] border border-red-500/30 bg-red-500/15 py-3 text-xs font-semibold text-red-400 active:scale-95 cursor-pointer"
          >
            Fechar Player
          </button>
        </div>

        {status && <p className="m-0 text-[11px] text-[var(--sc-accent-text)]">{status}</p>}
      </div>

      <p className="m-0 text-[11px] text-[var(--sc-text-muted)]">Savano Cine · Controle Remoto Local</p>
    </div>
  )
}
