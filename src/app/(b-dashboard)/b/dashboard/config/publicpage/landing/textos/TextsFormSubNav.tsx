'use client'

import { TEXTS_FORM_TABS, type TextsFormTab } from './textsFormConfig'

interface Props {
  active: TextsFormTab
  onChange: (tab: TextsFormTab) => void
}

export function TextsFormSubNav({ active, onChange }: Props) {
  return (
    <nav
      aria-label="Grupos de textos"
      className="flex gap-1 overflow-x-auto rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 p-1 overscroll-x-contain touch-pan-x"
    >
      {TEXTS_FORM_TABS.map(({ id, label }) => {
        const isActive = active === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            className={[
              'shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer',
              isActive
                ? 'bg-primary text-on-primary shadow-[0_2px_8px_rgba(0,80,97,0.12)]'
                : 'text-on-surface-variant hover:bg-primary/5 hover:text-primary',
            ].join(' ')}
          >
            {label}
          </button>
        )
      })}
    </nav>
  )
}
