import { Calendar, Download, Play, Tv } from 'lucide-react'
import { useMemo } from 'react'
import type { LibraryItem } from '../../domain/catalog'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

type CalendarViewProps = {
  profileId: string
  catalog: LibraryItem[]
  onOpenShow: (item: LibraryItem) => void
  onPlayShow: (item: LibraryItem) => void
}

/** Release & Episode Tracking Calendar for series in the household library/watchlist. */
export function CalendarView({ profileId, catalog, onOpenShow, onPlayShow }: CalendarViewProps) {
  const trackedSeries = useMemo(() => {
    const series = catalog.filter((item) => item.kind === 'Série' && item.sourceStatus !== 'offline')
    const prioritized = [...series].sort((a, b) => {
      const aScore = (a.inWatchlist ? 4 : 0) + (a.resume ? 2 : 0) + (a.year ?? 0) / 10000
      const bScore = (b.inWatchlist ? 4 : 0) + (b.resume ? 2 : 0) + (b.year ?? 0) / 10000
      return bScore - aScore
    })
    return prioritized.slice(0, 24)
  }, [catalog])

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 flex items-center gap-2 text-2xl font-bold tracking-tight text-[var(--sc-text-primary)]">
            <Calendar className="h-6 w-6 text-[var(--sc-accent-text)]" />
            Calendário de Séries
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--sc-text-secondary)]">
            Acompanhe suas séries em andamento, próximas temporadas e exporte o calendário para sua agenda.
          </p>
        </div>

        <a
          href={`/api/calendar.ics?profileId=${encodeURIComponent(profileId)}`}
          download="savano-cine-calendario.ics"
          className="inline-flex min-h-10 items-center gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] px-4 text-xs font-semibold text-[var(--sc-text-primary)] hover:bg-[var(--sc-bg-surface-hover)]"
        >
          <Download className="h-4 w-4 text-[var(--sc-accent-text)]" />
          Assinar / Baixar (.ics)
        </a>
      </div>

      {trackedSeries.length === 0 ? (
        <div className="rounded-[var(--sc-radius-xl)] border border-dashed border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] p-10 text-center">
          <p className="m-0 text-sm text-[var(--sc-text-secondary)]">
            Adicione séries à sua Minha Lista ou comece a assistir para acompanhar aqui.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {trackedSeries.map((show) => {
            const seasonCount = show.seasons?.length ?? 0
            const totalEps = show.seasons?.reduce((acc, s) => acc + s.episodes.length, 0) ?? 0
            const watchedEps =
              show.seasons?.reduce(
                (acc, s) => acc + s.episodes.filter((ep) => (ep.progress ?? 0) >= 90).length,
                0,
              ) ?? 0

            return (
              <article
                key={show.id}
                className="flex items-center gap-4 rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-3.5"
              >
                <div className="h-24 w-16 shrink-0 overflow-hidden rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-surface)]">
                  {show.artwork.posterUrl ? (
                    <img src={show.artwork.posterUrl} alt={show.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[var(--sc-text-muted)]">
                      <Tv className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {show.inWatchlist && <Badge tone="accent">Minha Lista</Badge>}
                    {show.resume && (
                      <Badge tone="neutral" className="sc-tabular">
                        T{show.resume.season}:E{show.resume.episode}
                      </Badge>
                    )}
                  </div>
                  <h2 className="m-0 truncate text-base font-bold text-[var(--sc-text-primary)]">{show.title}</h2>
                  <p className="sc-tabular m-0 text-xs text-[var(--sc-text-secondary)]">
                    {seasonCount} temp. · {watchedEps}/{totalEps} episódios assistidos
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="primary" onClick={() => onPlayShow(show)}>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {show.resume ? 'Continuar' : 'Assistir'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onOpenShow(show)}>
                      Episódios
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
