'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Search } from 'lucide-react'
import {
  FLAT_BOOKING_INSERT_VARS,
  filterBookingInsertVars,
  type FlatBookingInsertVar,
} from './booking-template-insert-vars'

const MENU_W = 340
const MENU_MAX_H = 420

function clampPosition(left: number, top: number) {
  if (typeof window === 'undefined') return { left, top }
  const pad = 8
  const vw = window.innerWidth
  const vh = window.innerHeight
  const l = Math.max(pad, Math.min(left, vw - MENU_W - pad))
  const t = Math.max(pad, Math.min(top, vh - MENU_MAX_H - pad))
  return { left: l, top: t }
}

function groupByCategory(rows: FlatBookingInsertVar[]): { group: string; items: FlatBookingInsertVar[] }[] {
  const order: string[] = []
  const map = new Map<string, FlatBookingInsertVar[]>()
  for (const row of rows) {
    if (!map.has(row.group)) {
      order.push(row.group)
      map.set(row.group, [])
    }
    map.get(row.group)!.push(row)
  }
  return order.map((group) => ({ group, items: map.get(group)! }))
}

export function TemplateVariableQuickAddMenu(props: {
  position: { left: number; top: number }
  onClose: () => void
  onPick: (varKey: string) => void
  actions?: { id: string; label: string; onClick: () => void }[]
}) {
  const { position, onClose, onPick, actions = [] } = props
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    queueMicrotask(() => inputRef.current?.focus())
  }, [])

  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [onClose])

  const filtered = useMemo(
    () => filterBookingInsertVars(FLAT_BOOKING_INSERT_VARS, query),
    [query],
  )

  const grouped = useMemo(() => groupByCategory(filtered), [filtered])

  const { left, top } = clampPosition(position.left, position.top)

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[200]" role="presentation">
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-black/30 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div
        className={[
          'absolute flex max-h-[min(420px,calc(100vh-16px))] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden',
          'rounded-2xl border border-outline-variant/50 bg-surface-container-highest shadow-[0_24px_48px_-12px_rgba(0,0,0,0.35)]',
        ].join(' ')}
        style={{ left, top }}
        role="dialog"
        aria-label="Inserir dados no texto"
        onMouseDown={(e) => {
          e.preventDefault()
        }}
      >
        <div className="shrink-0 border-b border-outline-variant/35 bg-surface-container-high/80 px-3 py-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-2.5 py-1.5">
            <Search className="size-4 shrink-0 text-on-surface-variant opacity-70" aria-hidden />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar…"
              className={[
                'min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-outline',
              ].join(' ')}
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filtered.length === 1) {
                  e.preventDefault()
                  onPick(filtered[0]!.var)
                }
                if (e.key === 'Enter' && filtered.length === 0) {
                  e.preventDefault()
                }
              }}
            />
          </div>
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {actions.length > 0 ? (
            <>
              <li className="px-1.5 pb-1 pt-1 first:pt-0.5">
                <span className="block text-[11px] font-semibold leading-none text-on-surface-variant">
                  Formatação
                </span>
              </li>
              {actions.map((action) => (
                <li key={action.id}>
                  <button
                    type="button"
                    className={[
                      'mb-0.5 flex w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium',
                      'text-on-surface hover:bg-primary/12 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/50',
                      'cursor-pointer transition-colors',
                    ].join(' ')}
                    onClick={action.onClick}
                  >
                    {action.label}
                  </button>
                </li>
              ))}
              <li className="my-2 border-t border-outline-variant/25" aria-hidden />
            </>
          ) : null}
          {grouped.map(({ group, items }, gi) => (
            <Fragment key={group}>
              {gi > 0 ? <li className="my-2 border-t border-outline-variant/25" aria-hidden /> : null}
              <li className="px-1.5 pb-1 pt-1 first:pt-0.5">
                <span className="block text-[11px] font-semibold leading-none text-on-surface-variant">
                  {group}
                </span>
              </li>
              {items.map((row) => (
                <li key={row.var}>
                  <button
                    type="button"
                    className={[
                      'mb-0.5 flex w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium',
                      'text-on-surface hover:bg-primary/12 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/50',
                      'cursor-pointer transition-colors',
                    ].join(' ')}
                    onClick={() => onPick(row.var)}
                  >
                    {row.label}
                  </button>
                </li>
              ))}
            </Fragment>
          ))}
          {filtered.length === 0 && (
            <li className="rounded-lg px-3 py-8 text-center">
              <p className="text-sm text-on-surface-variant">Nada encontrado.</p>
              <p className="mt-1 text-xs text-outline">Tente outras palavras ou limpe a busca.</p>
            </li>
          )}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
