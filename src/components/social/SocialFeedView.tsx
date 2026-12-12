import { Check, Clock, HeartHandshake, MessageSquareHeart, Plus, Send, Sparkles, Star, Trash2, Trophy, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { LibraryItem, Profile } from '../../domain/catalog'
import { getAvatarStyle, translateGenre } from '../../domain/uiHelpers'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SavanoLoader } from '../ui/SavanoLoader'

type SocialReview = {
  id: string
  profileId: string
  authorName: string
  authorAvatarKey: string
  contentKey: string
  contentType: 'movie' | 'series'
  title: string
  poster: string | null
  rating: number
  comment: string
  recommendedToProfileId: string | null
  recommendedToName: string | null
  updatedAt: string
}

type SocialFeedPayload = {
  reviews: SocialReview[]
  recommendedForMe: SocialReview[]
  stats: {
    watchedCount: number
    reviewCount: number
    avgRating: number
    watchedHours?: number
    favoriteGenre?: string | null
    achievements?: string[]
  }
}

type SocialFeedViewProps = {
  activeProfile: Profile
  profiles: Profile[]
  localCatalog: LibraryItem[]
  onOpenLocalItem: (item: LibraryItem) => void
  onSearchTitle: (title: string) => void
  onToggleWatchlist?: (item: LibraryItem) => void
}

/** Social Space: community reviews, ratings, profile stats and recommendations between household profiles. */
export function SocialFeedView({
  activeProfile,
  profiles,
  localCatalog,
  onOpenLocalItem,
  onSearchTitle,
  onToggleWatchlist,
}: SocialFeedViewProps) {
  const [data, setData] = useState<SocialFeedPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [titleInput, setTitleInput] = useState('')
  const [selectedLocalId, setSelectedLocalId] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [recommendedTo, setRecommendedTo] = useState('')
  const [posting, setPosting] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [feedFilter, setFeedFilter] = useState<'all' | 'mine' | 'recommended'>('all')
  const [feedSearch, setFeedSearch] = useState('')

  const loadFeed = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/social/feed?profileId=${encodeURIComponent(activeProfile.id)}`)
      if (res.ok) {
        const payload = (await res.json()) as SocialFeedPayload
        setData(payload)
      }
    } finally {
      setLoading(false)
    }
  }, [activeProfile.id])

  useEffect(() => {
    let active = true
    fetch(`/api/social/feed?profileId=${encodeURIComponent(activeProfile.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: SocialFeedPayload | null) => {
        if (active && payload) setData(payload)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [activeProfile.id])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const chosenLocal = localCatalog.find((item) => item.id === selectedLocalId)
    const finalTitle = (chosenLocal?.title || titleInput).trim()
    if (!finalTitle) return
    setPosting(true)
    setFeedback('')
    try {
      const res = await fetch('/api/social/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: activeProfile.id,
          contentKey: chosenLocal?.id || `title:${finalTitle.toLowerCase()}`,
          contentType: chosenLocal?.kind === 'Série' ? 'series' : 'movie',
          title: finalTitle,
          poster: chosenLocal?.artwork.posterUrl || chosenLocal?.artwork.bannerUrl || null,
          rating,
          comment: comment.trim(),
          recommendedToProfileId: recommendedTo || null,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        setFeedback(err?.error || 'Erro ao publicar avaliação.')
        return
      }
      setTitleInput('')
      setSelectedLocalId('')
      setComment('')
      setRecommendedTo('')
      setFeedback('Avaliação publicada no Espaço Social!')
      await loadFeed()
    } finally {
      setPosting(false)
    }
  }

  async function handleDelete(reviewId: string) {
    await fetch(`/api/social/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' })
    await loadFeed()
  }

  const findLocalMatch = useCallback(
    (review: SocialReview) => {
      if (review.contentKey.startsWith('local:')) {
        const id = review.contentKey.slice('local:'.length)
        const byId = localCatalog.find((item) => item.id === id)
        if (byId) return byId
      }
      return localCatalog.find(
        (item) => item.id === review.contentKey || item.title.toLowerCase() === review.title.toLowerCase(),
      )
    },
    [localCatalog],
  )

  const filteredReviews = useMemo(() => {
    const list = data?.reviews ?? []
    const q = feedSearch.trim().toLowerCase()
    return list.filter((rev) => {
      if (feedFilter === 'mine' && rev.profileId !== activeProfile.id) return false
      if (feedFilter === 'recommended' && rev.recommendedToProfileId !== activeProfile.id) return false
      if (q && !rev.title.toLowerCase().includes(q) && !rev.comment.toLowerCase().includes(q)) return false
      return true
    })
  }, [activeProfile.id, data?.reviews, feedFilter, feedSearch])

  function openReviewTarget(review: SocialReview) {
    const matched = findLocalMatch(review)
    if (matched) {
      onOpenLocalItem(matched)
    } else {
      onSearchTitle(review.title)
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 flex items-center gap-2 text-2xl font-bold tracking-tight text-[var(--sc-text-primary)]">
            <Users className="h-6 w-6 text-[var(--sc-accent-text)]" />
            Comunidade &amp; Diário
          </h1>
          <p className="mt-1 mb-0 text-sm text-[var(--sc-text-secondary)]">
            Avaliações, sessões recentes e indicações diretas entre os perfis da casa.
          </p>
        </div>

        {data && (
          <div
            aria-label="Estatísticas do perfil"
            className="flex flex-wrap items-center gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] px-3.5 py-2 text-xs"
          >
            <span className="sc-tabular font-semibold text-[var(--sc-text-primary)]">
              {data.stats.watchedCount} <span className="font-normal text-[var(--sc-text-muted)]">assistido(s)</span>
            </span>
            <span className="text-[var(--sc-border-strong)]">·</span>
            <span className="sc-tabular inline-flex items-center gap-1 font-semibold text-[var(--sc-text-primary)]">
              <Clock className="h-3.5 w-3.5 text-[var(--sc-accent-text)]" aria-hidden="true" />
              {(data.stats.watchedHours ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span className="font-normal text-[var(--sc-text-muted)]">h</span>
            </span>
            <span className="text-[var(--sc-border-strong)]">·</span>
            <span className="sc-tabular font-semibold text-[var(--sc-text-primary)]">
              {data.stats.reviewCount} <span className="font-normal text-[var(--sc-text-muted)]">avaliações</span>
            </span>
            <span className="text-[var(--sc-border-strong)]">·</span>
            <span className="sc-tabular inline-flex items-center gap-1 font-bold text-[var(--sc-accent-text)]">
              <Star className="h-3.5 w-3.5 fill-current" />
              {data.stats.avgRating > 0 ? data.stats.avgRating : '—'}
            </span>
            {data.stats.favoriteGenre && (
              <>
                <span className="text-[var(--sc-border-strong)]">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--sc-text-secondary)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sc-accent-text)]" aria-hidden="true" />
                  {translateGenre(data.stats.favoriteGenre)}
                </span>
              </>
            )}
          </div>
        )}

        {data && (data.stats.achievements?.length ?? 0) > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Últimas conquistas">
            {data.stats.achievements!.map((achievement) => (
              <li
                key={achievement}
                className="inline-flex items-center gap-1 rounded-[var(--sc-radius-sm)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--sc-text-secondary)]"
              >
                <Trophy className="h-3 w-3 text-[var(--sc-accent-text)]" aria-hidden="true" />
                {achievement}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Recommended for Active Profile */}
      {data && data.recommendedForMe.length > 0 && (
        <div className="space-y-3 rounded-[var(--sc-radius-lg)] border border-[var(--sc-accent)]/40 bg-[var(--sc-accent-soft)] p-5">
          <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
            <HeartHandshake className="h-5 w-5 text-[var(--sc-accent-text)]" />
            Indicados para {activeProfile.name} ({data.recommendedForMe.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {data.recommendedForMe.map((rec) => {
              const localMatch = findLocalMatch(rec)
              return (
                <div
                  key={`rec-${rec.id}`}
                  className="flex items-start justify-between gap-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--sc-text-primary)]">{rec.title}</span>
                      <Badge tone="gold" className="sc-tabular">{rec.rating}★</Badge>
                    </div>
                    <p className="m-0 text-xs text-[var(--sc-text-secondary)]">
                      Indicado por <strong>{rec.authorName}</strong>
                      {rec.comment ? `: "${rec.comment}"` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {localMatch && onToggleWatchlist && (
                      <Button
                        type="button"
                        size="sm"
                        variant={localMatch.inWatchlist ? 'primary' : 'secondary'}
                        onClick={() => onToggleWatchlist(localMatch)}
                      >
                        {localMatch.inWatchlist ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        {localMatch.inWatchlist ? 'Na lista' : 'Lista'}
                      </Button>
                    )}
                    <Button type="button" size="sm" onClick={() => openReviewTarget(rec)}>
                      Ver título
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* New Review & Recommendation Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-5"
      >
        <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
          <MessageSquareHeart className="h-5 w-5 text-[var(--sc-accent-text)]" />
          Compartilhar Avaliação ou Indicação
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <select
            value={selectedLocalId}
            onChange={(e) => {
              setSelectedLocalId(e.target.value)
              const found = localCatalog.find((i) => i.id === e.target.value)
              if (found) setTitleInput(found.title)
            }}
            className="h-10 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs text-[var(--sc-text-primary)]"
          >
            <option value="">Escolher do Acervo Local (ou digite ao lado)...</option>
            {localCatalog.slice(0, 120).map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({item.kind})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={titleInput}
            onChange={(e) => {
              setTitleInput(e.target.value)
              if (selectedLocalId) setSelectedLocalId('')
            }}
            placeholder="Nome do filme ou série (ex.: Duna, Gravity Falls...)"
            required
            className="h-10 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[var(--sc-text-secondary)]">Nota:</span>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--sc-bg-surface)] cursor-pointer"
                aria-label={`${star} estrela(s)`}
              >
                <Star
                  className={`h-5 w-5 ${
                    star <= rating ? 'fill-[var(--sc-accent)] text-[var(--sc-accent-text)]' : 'text-[var(--sc-text-muted)]'
                  }`}
                />
              </button>
            ))}
          </div>

          <select
            value={recommendedTo}
            onChange={(e) => setRecommendedTo(e.target.value)}
            className="h-9 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs text-[var(--sc-text-primary)]"
          >
            <option value="">Indicar para alguém? (opcional)</option>
            {profiles
              .filter((p) => p.id !== activeProfile.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  Indicar para {p.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="O que você achou? Vale a pena assistir?"
            maxLength={500}
            className="min-w-[240px] flex-1 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 py-2 text-xs text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)]"
          />
          <Button type="submit" disabled={posting}>
            <Send className="h-3.5 w-3.5" />
            {posting ? 'Publicando...' : 'Publicar'}
          </Button>
        </div>
        {feedback && <p className="m-0 text-xs font-medium text-[var(--sc-accent-text)]">{feedback}</p>}
      </form>

      {/* Community Feed */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[var(--sc-text-primary)]">
            <Sparkles className="h-4 w-4 text-[var(--sc-accent-text)]" />
            Avaliações Recentes da Comunidade <span className="sc-tabular text-[var(--sc-text-muted)]">({filteredReviews.length})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder="Filtrar diário..."
              aria-label="Filtrar diário da comunidade"
              className="h-9 w-44 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3 text-xs text-[var(--sc-text-primary)] placeholder:text-[var(--sc-text-muted)]"
            />
            <div className="inline-flex rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-0.5 gap-0.5">
              {(
                [
                  { id: 'all', label: 'Tudo' },
                  { id: 'mine', label: 'Minhas' },
                  { id: 'recommended', label: 'Para mim' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedFilter(tab.id)}
                  className={`rounded-[var(--sc-radius-sm)] px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    feedFilter === tab.id
                      ? 'bg-[var(--sc-accent)] text-[var(--sc-accent-ink)]'
                      : 'text-[var(--sc-text-secondary)] hover:text-[var(--sc-text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {loading ? (
          <SavanoLoader label="Carregando avaliações da comunidade..." />
        ) : filteredReviews.length === 0 ? (
          <p className="rounded-[var(--sc-radius-lg)] border border-dashed border-[var(--sc-border-subtle)] p-8 text-center text-xs text-[var(--sc-text-muted)]">
            {data && data.reviews.length > 0
              ? 'Nenhuma avaliação encontrada para o filtro atual.'
              : 'Nenhuma avaliação postada ainda. Seja o primeiro a avaliar ou indicar um título!'}
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredReviews.map((rev) => {
              const avatar = getAvatarStyle(rev.authorAvatarKey)
              const canDelete = rev.profileId === activeProfile.id && !rev.id.startsWith('legacy-')
              return (
                <article
                  key={rev.id}
                  className="flex gap-3.5 rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-elevated)] p-4"
                >
                  {rev.poster ? (
                    <img
                      src={rev.poster}
                      alt={rev.title}
                      className="h-24 w-16 shrink-0 rounded-[var(--sc-radius-sm)] object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-[var(--sc-radius-sm)] bg-[var(--sc-bg-surface)] p-1 text-center text-[10px] font-bold text-[var(--sc-text-muted)]">
                      {rev.title}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold text-white"
                          style={{ background: avatar.background }}
                        >
                          {avatar.imageUrl ? (
                            <img src={avatar.imageUrl} alt={rev.authorName} className="h-full w-full object-cover" />
                          ) : (
                            avatar.badge
                          )}
                        </span>
                        <span className="text-xs font-bold text-[var(--sc-text-primary)]">{rev.authorName}</span>
                        <span className="sc-tabular text-[11px] text-[var(--sc-text-muted)]">
                          {new Date(rev.updatedAt).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(rev.id)}
                          aria-label="Excluir avaliação"
                          title="Excluir avaliação"
                          className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--sc-text-muted)] hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openReviewTarget(rev)}
                        className="border-0 bg-transparent p-0 text-left text-sm font-bold text-[var(--sc-text-primary)] hover:text-[var(--sc-accent-text)] cursor-pointer"
                      >
                        {rev.title}
                      </button>
                      <Badge tone="gold">{'★'.repeat(rev.rating)}</Badge>
                      {rev.recommendedToName && (
                        <Badge tone="accent">Indicado para {rev.recommendedToName}</Badge>
                      )}
                    </div>
                    {rev.comment && (
                      <p className="m-0 text-xs leading-relaxed text-[var(--sc-text-secondary)]">“{rev.comment}”</p>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
