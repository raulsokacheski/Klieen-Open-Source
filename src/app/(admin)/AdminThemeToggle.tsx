'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'

interface Props {
  compact?: boolean
}

export function AdminThemeToggle({ compact = false }: Props) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Modo claro' : 'Modo escuro'}
      className={[
        'flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-highest/60 hover:text-primary transition-colors cursor-pointer',
        compact ? 'w-8 h-8' : 'w-9 h-9',
      ].join(' ')}
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}
