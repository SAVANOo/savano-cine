import { Download, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { fetchWithTimeout } from '../../domain/http'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

type TelemetryEventRow = {
  id: number
  ts: string
  category: string
  name: string
  status?: string | null
  durationMs?: number | null
  targetId?: string | null
  view?: string | null
  rapidCount?: number
}

type Summary = {
  windowHours?: number
  totalEvents?: number
  uniqueSessions?: number
}

/**
 * On-device diagnostics: onboarding funnel, failed streams and boundary errors.
 * Works in local mode (SQLite) and remote mode (server telemetry).
 */
export function DiagnosticsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [events, setEvents] = useState<TelemetryEventRow[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setNotice('')
    try {
      const [eventsRes, summaryRes] = await Promise.all([
        fetchWithTimeout('/api/telemetry/events?limit=60', {}, 10000),
        fetchWithTimeout('/api/telemetry/summary?hours=24', {}, 10000),
      ])
      const rows = eventsRes.ok ? await eventsRes.json().catch(() => []) : []
      setEvents(Array.isArray(rows) ? rows : [])
      setSummary(summaryRes.ok ? await summaryRes.json().catch(() => null) : null)
    } catch {
      setNotice('Não foi possível carregar o diagnóstico agora.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) void load()
    })
    return () => {
      active = false
    }
  }, [open, load])

  async function exportJson() {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), summary, events }, null, 2)
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Diagnóstico Savano Cine', text: payload })
        return
      }
      const blob = new Blob([payload], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'savano-cine-diagnostico.json'
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setNotice('Não foi possível exportar o diagnóstico.')
    }
  }

  async function clearEvents() {
    try {
      const res = await fetchWithTimeout('/api/telemetry/events', { method: 'DELETE' }, 10000)
      if (res.ok) {
        setEvents([])
        setNotice('Eventos apagados.')
      }
    } catch {
      setNotice('Falha ao apagar os eventos.')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Diagnóstico" subtitle="Funil, falhas e erros deste aparelho" maxWidthClass="max-w-3xl">
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--sc-text-secondary)]">
            <Badge tone="neutral">{summary?.totalEvents ?? events.length} evento(s)</Badge>
            <Badge tone="neutral">{summary?.uniqueSessions ?? '—'} sessão(ões)</Badge>
            <span>Janela: {summary?.windowHours ?? 24}h</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => void exportJson()}>
              <Download className="h-3.5 w-3.5" />
              Exportar
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => void clearEvents()}>
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </Button>
          </div>
        </div>

        {notice && <p className="m-0 text-xs text-[var(--sc-text-secondary)]">{notice}</p>}

        <div className="max-h-[55vh] overflow-auto rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)]">
          {events.length === 0 ? (
            <p className="m-0 p-6 text-center text-xs text-[var(--sc-text-muted)]">
              Nenhum evento registrado ainda. Navegue pelo app e volte aqui.
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[var(--sc-bg-elevated)] text-[var(--sc-text-muted)]">
                <tr>
                  <th className="p-2 font-semibold">Quando</th>
                  <th className="p-2 font-semibold">Categoria</th>
                  <th className="p-2 font-semibold">Evento</th>
                  <th className="p-2 font-semibold">Alvo</th>
                  <th className="p-2 font-semibold">ms</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={`${event.id}-${event.ts}`} className="border-t border-[var(--sc-border-subtle)]">
                    <td className="whitespace-nowrap p-2 text-[var(--sc-text-muted)]">
                      {String(event.ts || '').slice(11, 19)}
                    </td>
                    <td className="p-2 text-[var(--sc-text-secondary)]">{event.category}</td>
                    <td className="p-2 font-semibold text-[var(--sc-text-primary)]">
                      {event.name}
                      {event.status === 'error' && <span className="ml-1 text-red-400">erro</span>}
                    </td>
                    <td className="max-w-[180px] truncate p-2 text-[var(--sc-text-secondary)]" title={event.targetId || ''}>
                      {event.targetId || event.view || '—'}
                    </td>
                    <td className="sc-tabular p-2 text-[var(--sc-text-muted)]">
                      {typeof event.durationMs === 'number' ? Math.round(event.durationMs) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="m-0 text-[11px] text-[var(--sc-text-muted)]">
          O diagnóstico não inclui chaves, senhas nem arquivos. No modo local os dados ficam no SQLite do aparelho.
        </p>
      </div>
    </Modal>
  )
}
