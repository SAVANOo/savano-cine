import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'

type ProfileSettingsModalProps = {
  open: boolean
  profileId: string
  profileName: string
  onClose: () => void
}

/** Dedicated per-profile playback, subtitle, and accessibility preferences modal. */
export function ProfileSettingsModal({ open, profileId, profileName, onClose }: ProfileSettingsModalProps) {
  const [pauseOnBlur, setPauseOnBlur] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-pause-blur:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [fullscreenClock, setFullscreenClock] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-fs-clock:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [autoSkipIntro, setAutoSkipIntro] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-auto-skip:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [hideRatings, setHideRatings] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-hide-ratings:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [forceStereo, setForceStereo] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-force-stereo:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [preferExternalSubs, setPreferExternalSubs] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-prefer-external-subs:${profileId}`) !== '0'
    } catch {
      return true
    }
  })
  const [autoPlayBest, setAutoPlayBest] = useState(() => {
    try {
      return localStorage.getItem(`savano-cine-autoplay-best:${profileId}`) === '1'
    } catch {
      return false
    }
  })
  const [nextEpTriggerSec, setNextEpTriggerSec] = useState<15 | 30 | 60 | 90>(() => {
    try {
      const val = Number(localStorage.getItem(`savano-cine-next-ep-sec:${profileId}`) || 30)
      return val === 15 || val === 60 || val === 90 ? val : 30
    } catch {
      return 30
    }
  })
  const [videoScale, setVideoScale] = useState<'contain' | 'cover' | 'fill'>(() => {
    try {
      const val = localStorage.getItem(`savano-cine-scale:${profileId}`)
      return val === 'cover' || val === 'fill' ? val : 'contain'
    } catch {
      return 'contain'
    }
  })
  const [sourceLang, setSourceLang] = useState<'pt-any' | 'pt-br' | 'en' | 'all'>(() => {
    try {
      const val = localStorage.getItem(`savano-cine-source-lang:${profileId}`)
      return val === 'pt-br' || val === 'en' || val === 'all' ? val : 'pt-any'
    } catch {
      return 'pt-any'
    }
  })

  function saveFlag(key: string, value: boolean, setter: (v: boolean) => void) {
    setter(value)
    try {
      localStorage.setItem(`${key}:${profileId}`, value ? '1' : '0')
    } catch {
      // ignore
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Preferências · ${profileName}`} subtitle="Configurações de reprodução e visualização deste perfil" maxWidthClass="max-w-lg">
      <div className="space-y-4 text-sm">
        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Pausar ao minimizar / trocar de aba</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Pausa o vídeo automaticamente se você sair da janela</span>
          </div>
          <input
            type="checkbox"
            checked={pauseOnBlur}
            onChange={(e) => saveFlag('savano-cine-pause-blur', e.target.checked, setPauseOnBlur)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Relógio discreto em tela cheia</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Exibe a hora atual no canto superior durante a reprodução</span>
          </div>
          <input
            type="checkbox"
            checked={fullscreenClock}
            onChange={(e) => saveFlag('savano-cine-fs-clock', e.target.checked, setFullscreenClock)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Pular abertura automaticamente</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Avança +85s no início de episódios de séries</span>
          </div>
          <input
            type="checkbox"
            checked={autoSkipIntro}
            onChange={(e) => saveFlag('savano-cine-auto-skip', e.target.checked, setAutoSkipIntro)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Ocultar notas (anti-spoiler)</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Evita exibir avaliações numéricas antes de assistir</span>
          </div>
          <input
            type="checkbox"
            checked={hideRatings}
            onChange={(e) => saveFlag('savano-cine-hide-ratings', e.target.checked, setHideRatings)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Force Stereo Downmix (2.0)</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Realça falas baixas em arquivos 5.1 em fones e notebooks</span>
          </div>
          <input
            type="checkbox"
            checked={forceStereo}
            onChange={(e) => saveFlag('savano-cine-force-stereo', e.target.checked, setForceStereo)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Priorizar legendas externas (addons)</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">
              Desative para usar primeiro as faixas de legenda embutidas no arquivo
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferExternalSubs}
            onChange={(e) => saveFlag('savano-cine-prefer-external-subs', e.target.checked, setPreferExternalSubs)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5 cursor-pointer">
          <div>
            <strong className="block text-[var(--sc-text-primary)]">Auto-play na melhor fonte online</strong>
            <span className="text-xs text-[var(--sc-text-secondary)]">Inicia automaticamente o melhor stream compatível ao abrir um título online</span>
          </div>
          <input
            type="checkbox"
            checked={autoPlayBest}
            onChange={(e) => saveFlag('savano-cine-autoplay-best', e.target.checked, setAutoPlayBest)}
            className="h-4 w-4 accent-[var(--sc-accent)]"
          />
        </label>

        <div className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="block text-[var(--sc-text-primary)]">Popup Próximo Episódio</strong>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {([15, 30, 60, 90] as const).map((sec) => (
              <Button
                key={sec}
                size="sm"
                variant={nextEpTriggerSec === sec ? 'primary' : 'secondary'}
                onClick={() => {
                  setNextEpTriggerSec(sec)
                  try {
                    localStorage.setItem(`savano-cine-next-ep-sec:${profileId}`, String(sec))
                  } catch {
                    // ignore
                  }
                }}
              >
                {sec}s
              </Button>
            ))}
          </div>
        </div>

        <div className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="block text-[var(--sc-text-primary)]">Escala padrão do vídeo</strong>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'contain', label: 'Original' },
                { id: 'cover', label: 'Preencher' },
                { id: 'fill', label: 'Esticar' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.id}
                size="sm"
                variant={videoScale === opt.id ? 'primary' : 'secondary'}
                onClick={() => {
                  setVideoScale(opt.id)
                  try {
                    localStorage.setItem(`savano-cine-scale:${profileId}`, opt.id)
                  } catch {
                    // ignore
                  }
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] p-3.5">
          <strong className="block text-[var(--sc-text-primary)]">Idioma preferido das fontes online</strong>
          <span className="text-xs text-[var(--sc-text-secondary)]">Prioriza e segrega automaticamente streams deste idioma</span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'pt-any', label: 'Português (Dub + Leg)' },
                { id: 'pt-br', label: 'Somente Dublado PT-BR' },
                { id: 'en', label: 'Inglês / Original' },
                { id: 'all', label: 'Todos os idiomas' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.id}
                size="sm"
                variant={sourceLang === opt.id ? 'primary' : 'secondary'}
                onClick={() => {
                  setSourceLang(opt.id)
                  try {
                    localStorage.setItem(`savano-cine-source-lang:${profileId}`, opt.id)
                  } catch {
                    // ignore
                  }
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="primary" onClick={onClose}>
            Concluir
          </Button>
        </div>
      </div>
    </Modal>
  )
}
