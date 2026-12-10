import { Lock, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Profile } from '../../domain/catalog'
import { getAvatarStyle } from '../../domain/uiHelpers'
import { SavanoLogo } from '../ui/SavanoLogo'

type ProfileGateProps = {
  profiles: Profile[]
  backdropUrl?: string
  onSelectProfile: (profileId: string) => void
  onAddProfile: () => void
  onEditProfile: (profile: Profile) => void
}

/**
 * Netflix-style "Quem está assistindo?" full-screen profile selector.
 * Shown on first visit, incognito sessions, or when the 24h profile cookie TTL expires.
 */
export function ProfileGate({
  profiles,
  backdropUrl,
  onSelectProfile,
  onAddProfile,
  onEditProfile,
}: ProfileGateProps) {
  const [managing, setManaging] = useState(false)

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-[var(--sc-bg-canvas)] px-6 py-10 text-[var(--sc-text-primary)]"
      role="dialog"
      aria-modal="true"
      aria-label="Quem está assistindo?"
    >
      {backdropUrl && (
        <img
          src={backdropUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-15 blur-md"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[var(--sc-bg-canvas)]/75 via-[var(--sc-bg-canvas)]/60 to-[var(--sc-bg-canvas)]" />

      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-8 text-center">
        <div className="flex items-center gap-2.5">
          <SavanoLogo size={38} className="shadow-lg" />
          <span className="text-lg font-bold tracking-tight text-[var(--sc-text-primary)]">Savano Cine</span>
        </div>

        <h1 className="m-0 text-3xl font-black tracking-tight text-[var(--sc-text-primary)] sm:text-5xl">
          {managing ? 'Gerenciar perfis' : 'Quem está assistindo?'}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-7">
          {profiles.map((profile) => {
            const style = getAvatarStyle(profile.avatarKey)
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => (managing ? onEditProfile(profile) : onSelectProfile(profile.id))}
                className="group flex w-28 flex-col items-center gap-3 border-0 bg-transparent p-0 text-center cursor-pointer sm:w-32"
              >
                <div
                  className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-[var(--sc-radius-lg)] border-2 border-[var(--sc-border-strong)] shadow-2xl transition-all duration-200 group-hover:scale-105 group-hover:border-[var(--sc-accent)] sm:h-32 sm:w-32"
                  style={{ background: style.background }}
                >
                  {style.imageUrl ? (
                    <img
                      src={style.imageUrl}
                      alt={profile.name}
                      className={`h-full w-full object-cover transition ${managing ? 'opacity-50' : ''}`}
                    />
                  ) : (
                    <span className="text-3xl font-black text-white">{style.badge}</span>
                  )}

                  {Boolean(profile.hasPassword) && (
                    <span
                      title="Perfil protegido por senha"
                      className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  )}

                  {Boolean(profile.isKids) && (
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      Infantil
                    </span>
                  )}

                  {managing && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-black/70 text-white">
                        <Pencil className="h-4 w-4" />
                      </span>
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-sm font-semibold text-[var(--sc-text-secondary)] transition group-hover:text-[var(--sc-text-primary)]">
                  {profile.name}
                </span>
                <span className="sc-tabular text-[11px] text-[var(--sc-text-muted)]">
                  {profile.watchedCount ?? 0} assistido(s)
                </span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={onAddProfile}
            className="group flex w-28 flex-col items-center gap-3 border-0 bg-transparent p-0 text-center cursor-pointer sm:w-32"
          >
            <div className="flex h-28 w-28 items-center justify-center rounded-[var(--sc-radius-lg)] border-2 border-dashed border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] text-[var(--sc-text-secondary)] transition-all duration-200 group-hover:scale-105 group-hover:border-[var(--sc-accent)] group-hover:text-[var(--sc-accent)] sm:h-32 sm:w-32">
              <Plus className="h-10 w-10" />
            </div>
            <span className="text-sm font-semibold text-[var(--sc-text-secondary)] transition group-hover:text-[var(--sc-text-primary)]">
              Adicionar perfil
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setManaging((value) => !value)}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--sc-border-strong)] bg-[var(--sc-bg-surface)] px-5 py-2 text-xs font-semibold text-[var(--sc-text-primary)] transition hover:border-[var(--sc-accent)] hover:bg-[var(--sc-bg-surface-hover)] cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
          {managing ? 'Concluir' : 'Gerenciar perfis'}
        </button>
      </div>
    </div>
  )
}
