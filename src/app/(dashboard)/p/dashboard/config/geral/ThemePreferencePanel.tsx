'use client'

import { Moon, Palette, Sun } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'

const OPTIONS = [
  { value: 'light' as const, label: 'Claro', icon: Sun },
  { value: 'dark' as const, label: 'Escuro', icon: Moon },
]

export function ThemePreferencePanel() {
  const { theme, mounted, setTheme } = useTheme()

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50">
        <h2 className="text-sm font-bold text-on-surface">Outras preferências da agenda</h2>
        <p className="text-xs text-on-surface-variant mt-0.5">Aparência do painel</p>
      </div>

      <div className="flex items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant">
            <Palette className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface leading-tight">Tema</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Escolha entre modo claro ou escuro
            </p>
          </div>
        </div>

        <div
          className="flex shrink-0 rounded-xl border border-outline-variant/50 bg-surface-container p-0.5"
          role="group"
          aria-label="Tema do painel"
        >
          {OPTIONS.map((opt) => {
            const active = mounted && theme === opt.value
            const Icon = opt.icon
            return (
              <button
                key={opt.value}
                type="button"
                disabled={!mounted}
                onClick={() => setTheme(opt.value)}
                className={[
                  'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-11',
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high',
                  !mounted && 'opacity-60 cursor-wait',
                ].join(' ')}
                aria-pressed={active}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
