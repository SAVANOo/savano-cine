import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

export type SearchableSelectOption = { value: string; label: string; hint?: string }

type SearchableSelectProps = {
  label: string
  value: string
  options: SearchableSelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  className?: string
  emptyMessage?: string
}

/** Accessible typeahead dropdown for long option lists (genres, languages, addons). */
export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Selecionar',
  searchPlaceholder = 'Digitar para filtrar...',
  className = '',
  emptyMessage = 'Nenhum resultado.',
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listId = useId()

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return options
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(term) || opt.value.toLowerCase().includes(term),
    )
  }, [options, query])

  const selectedLabel = options.find((opt) => opt.value === value)?.label ?? placeholder

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])

  const safeHighlight = filtered.length === 0 ? 0 : Math.min(highlight, filtered.length - 1)

  function commit(optionValue: string) {
    onChange(optionValue)
    setOpen(false)
  }

  function toggleOpen() {
    setOpen((prev) => {
      const next = !prev
      if (next) {
        setQuery('')
        setHighlight(0)
      }
      return next
    })
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={`${label}: ${selectedLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-[var(--sc-radius-md)] border border-[var(--sc-border-subtle)] bg-[var(--sc-bg-surface)] px-3.5 text-xs font-semibold text-[var(--sc-text-primary)] transition hover:border-[var(--sc-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sc-accent)] cursor-pointer"
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute top-[calc(100%+6px)] left-0 z-50 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--sc-radius-lg)] border border-[var(--sc-border-strong)] bg-[var(--sc-bg-elevated)] shadow-[var(--sc-shadow-modal)]">
          <div className="flex items-center gap-2 border-b border-[var(--sc-border-subtle)] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--sc-text-muted)]" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setHighlight(0)
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setHighlight((prev) => Math.min(prev + 1, filtered.length - 1))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setHighlight((prev) => Math.max(prev - 1, 0))
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  const option = filtered[safeHighlight]
                  if (option) commit(option.value)
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={`Buscar em ${label}`}
              aria-controls={listId}
              className="h-7 w-full border-0 bg-transparent text-xs text-[var(--sc-text-primary)] outline-none placeholder:text-[var(--sc-text-muted)]"
            />
          </div>
          <ul id={listId} role="listbox" aria-label={label} className="max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <li className="px-2.5 py-2 text-xs text-[var(--sc-text-muted)]">{emptyMessage}</li>
            ) : (
              filtered.map((opt, index) => {
                const active = opt.value === value
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setHighlight(index)}
                      onClick={() => commit(opt.value)}
                      className={`flex w-full items-center justify-between gap-2 rounded-[var(--sc-radius-sm)] px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        index === safeHighlight
                          ? 'bg-[var(--sc-bg-surface-hover)] text-[var(--sc-text-primary)]'
                          : 'text-[var(--sc-text-secondary)]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sc-accent-text)]" aria-hidden="true" />}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
