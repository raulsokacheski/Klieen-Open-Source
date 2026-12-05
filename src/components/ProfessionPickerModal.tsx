'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search, X } from 'lucide-react'
import {
  PRESET_SELECT_OTHER,
  filterProfessionCategories,
  type ProfessionCategory,
} from '@/lib/constants/health-specialties'

type Props = {
  open: boolean
  onClose: () => void
  selectedValue: string
  emptyOptionLabel: string
  onSelect: (value: string) => void
  title?: string
}

const listItemClass =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface transition-colors hover:bg-surface-container-high dark:hover:bg-surface-container-high'

export function ProfessionPickerModal({
  open,
  onClose,
  selectedValue,
  emptyOptionLabel,
  onSelect,
  title = 'Selecionar profissão',
}: Props) {
  const searchId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')

  const filteredCategories = useMemo(
    () => filterProfessionCategories(query),
    [query],
  )

  const totalMatches = useMemo(
    () => filteredCategories.reduce((n, c) => n + c.professions.length, 0),
    [filteredCategories],
  )

  const handleClose = useCallback(() => {
    setQuery('')
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t = window.setTimeout(() => searchRef.current?.focus(), 50)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, handleClose])

  if (!open || typeof document === 'undefined') return null

  function pick(value: string) {
    onSelect(value)
    handleClose()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center overscroll-contain bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profession-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose()
      }}
    >
      <div
        className="flex max-h-[min(92dvh,640px)] w-full flex-col overflow-hidden rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl sm:max-w-lg sm:rounded-3xl dark:bg-surface-container-lowest"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-outline-variant/25 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id="profession-picker-title" className="text-base font-bold text-on-surface">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Busque ou navegue por área clínica
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="shrink-0 border-b border-outline-variant/20 px-4 py-3 sm:px-5">
          <label htmlFor={searchId} className="sr-only">
            Buscar profissão
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/60"
              aria-hidden
            />
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar profissão…"
              autoComplete="off"
              className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high py-2.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
          <div className="mb-2">
            <button
              type="button"
              onClick={() => pick('')}
              className={
                listItemClass +
                (selectedValue === '' ? ' bg-primary/10 ring-1 ring-primary/25' : '')
              }
            >
              <Check
                className={
                  'h-3.5 w-3.5 shrink-0 ' +
                  (selectedValue === '' ? 'text-primary opacity-100' : 'opacity-0')
                }
                aria-hidden
              />
              <span className="text-on-surface-variant">{emptyOptionLabel}</span>
            </button>
          </div>

          {totalMatches === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-on-surface-variant">
              Nenhuma profissão encontrada para &quot;{query.trim()}&quot;.
            </p>
          ) : (
            filteredCategories.map((cat) => (
              <CategoryBlock
                key={cat.id}
                category={cat}
                selectedValue={selectedValue}
                onPick={pick}
                compact={Boolean(query.trim())}
              />
            ))
          )}
        </div>

        <div className="shrink-0 border-t border-outline-variant/25 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => pick(PRESET_SELECT_OTHER)}
            className={
              listItemClass +
              ' border border-dashed border-outline-variant/50 ' +
              (selectedValue === PRESET_SELECT_OTHER
                ? ' bg-primary/10 ring-1 ring-primary/25'
                : ' bg-surface-container-low/80')
            }
          >
            <Check
              className={
                'h-3.5 w-3.5 shrink-0 ' +
                (selectedValue === PRESET_SELECT_OTHER
                  ? 'text-primary opacity-100'
                  : 'opacity-0')
              }
              aria-hidden
            />
            <span>Outra profissão (digitar manualmente)</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function CategoryBlock({
  category,
  selectedValue,
  onPick,
  compact,
}: {
  category: ProfessionCategory
  selectedValue: string
  onPick: (value: string) => void
  compact: boolean
}) {
  return (
    <section className="mb-4 last:mb-1">
      {!compact && (
        <h3 className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-wider text-primary/90">
          {category.label}
        </h3>
      )}
      {compact && (
        <h3 className="mb-1 px-2 text-xs font-semibold text-on-surface-variant">
          {category.label}
        </h3>
      )}
      <ul className="space-y-0.5">
        {category.professions.map((profession) => {
          const isSelected = selectedValue === profession
          return (
            <li key={profession}>
              <button
                type="button"
                onClick={() => onPick(profession)}
                className={
                  listItemClass +
                  (isSelected ? ' bg-primary/10 ring-1 ring-primary/25' : '')
                }
              >
                <Check
                  className={
                    'h-3.5 w-3.5 shrink-0 ' +
                    (isSelected ? 'text-primary opacity-100' : 'opacity-0')
                  }
                  aria-hidden
                />
                <span className="min-w-0">{profession}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
