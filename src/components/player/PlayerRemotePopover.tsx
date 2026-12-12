import { X } from 'lucide-react'

type PlayerRemotePopoverProps = {
  open: boolean
  minimized?: boolean
  sessionCode: string
  qrUrl?: string
  targetUrl?: string
  onClose: () => void
}

/** Phone-as-remote popover with the session QR code and direct link. */
export function PlayerRemotePopover({
  open,
  minimized = false,
  sessionCode,
  qrUrl,
  targetUrl,
  onClose,
}: PlayerRemotePopoverProps) {
  if (!open || minimized) return null
  return (
    <div className="pointer-events-auto absolute top-20 right-6 z-30 w-72 space-y-3 rounded-[var(--sc-radius-lg)] border border-white/15 bg-[#11131b]/95 p-4 text-center text-xs text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <strong className="text-sm">Controle no Celular</strong>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar controle remoto"
          className="text-white/60 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {qrUrl && <img src={qrUrl} alt="QR Controle Remoto" className="mx-auto h-36 w-36 rounded-lg bg-white p-1.5" />}
      <p className="m-0 text-[11px] text-white/70">
        Escaneie no mesmo Wi-Fi para controlar toda a sessão (Play, Pause, Volume e Próximo Ep).
      </p>
      {targetUrl && (
        <p className="m-0 break-all rounded bg-white/5 px-2 py-1 font-mono text-[10px] text-[var(--sc-accent-text)]">
          {targetUrl}
        </p>
      )}
      <a
        href={targetUrl || `/?remote=${encodeURIComponent(sessionCode)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-block rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
      >
        Abrir link ({sessionCode})
      </a>
    </div>
  )
}
