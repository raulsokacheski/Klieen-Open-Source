'use client'

import { LayoutGrid, List } from 'lucide-react'
import type { PersistedViewMode } from '@/hooks/usePersistedViewMode'

const btnBase =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer'

type Props = {
  mode: PersistedViewMode
  onChange: (mode: PersistedViewMode) => void
  /** Evita flash antes de ler localStorage. */
  hydrated?: boolean
  className?: string
}

export function ListViewModeToggle({ mode, onChange, hydrated = true, className = '' }: Props) {
  return (
    <div
      role="group"
      aria-label="Modo de visualização"
      className={`inline-flex rounded-xl border border-outline-variant/35 bg-surface-container-high/50 p-0.5 ${
        hydrated ? '' : 'opacity-0 pointer-events-none'
      } ${className}`.trim()}
    >
      <button
        type="button"
        onClick={() => onChange('cards')}
        aria-pressed={mode === 'cards'}
        title="Visualização em cards"
        className={`${btnBase} ${
          mode === 'cards'
            ? 'bg-surface-container-lowest text-primary shadow-sm'
            : 'text-on-surface-variant hover:text-primary'
        }`}
      >
        <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only">Cards</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-pressed={mode === 'list'}
        title="Visualização em lista"
        className={`${btnBase} ${
          mode === 'list'
            ? 'bg-surface-container-lowest text-primary shadow-sm'
            : 'text-on-surface-variant hover:text-primary'
        }`}
      >
        <List className="h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only">Lista</span>
      </button>
    </div>
  )
}
