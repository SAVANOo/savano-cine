import { X } from 'lucide-react'
import type { PlayerShortcuts } from '../../domain/playerShortcuts'

type PlayerShortcutsModalProps = {
  open: boolean
  shortcuts: PlayerShortcuts
  onClose: () => void
}

/** Keyboard shortcuts reference for the immersive player, reflecting the profile map. */
export function PlayerShortcutsModal({ open, shortcuts, onClose }: PlayerShortcutsModalProps) {
  if (!open) return null
  const rows: Array<[string, string]> = [
    [`Espaço / ${shortcuts.playPause.toUpperCase()}`, 'Play / Pausar'],
    ['Segurar Espaço', 'Acelerar 2x'],
    [
      `${shortcuts.seekBack === 'arrowleft' ? '←' : shortcuts.seekBack.toUpperCase()} / ${shortcuts.seekForward === 'arrowright' ? '→' : shortcuts.seekForward.toUpperCase()}`,
      'Voltar / Avançar 10s',
    ],
    ['↑ / ↓ ou Scroll', 'Volume'],
    [shortcuts.toggleMute.toUpperCase(), 'Silenciar'],
    [shortcuts.toggleSub.toUpperCase(), 'Idioma e legendas'],
    [`Shift + ${shortcuts.nextEp.toUpperCase()}`, 'Próximo episódio'],
    [shortcuts.fullscreen.toUpperCase(), 'Tela cheia'],
    ['Z', 'Escala (Contain/Cover/Fill)'],
    ['D', 'Estatísticas do stream'],
  ]
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-3 rounded-[var(--sc-radius-xl)] border border-white/15 bg-[#12141c] p-5 text-xs text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <strong className="text-sm">Atalhos do Player</strong>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white cursor-pointer" aria-label="Fechar atalhos">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {rows.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between gap-2 rounded bg-white/5 px-2.5 py-1.5">
              <span className="text-white/75">{desc}</span>
              <kbd className="sc-mono rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--sc-accent-text)]">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
