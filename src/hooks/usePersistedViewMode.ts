'use client'

import { useCallback, useEffect, useState } from 'react'

export type PersistedViewMode = 'cards' | 'list'

export function usePersistedViewMode(
  storageKey: string,
  defaultMode: PersistedViewMode = 'cards',
): {
  mode: PersistedViewMode
  setMode: (mode: PersistedViewMode) => void
  hydrated: boolean
} {
  const [mode, setModeState] = useState<PersistedViewMode>(defaultMode)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored === 'cards' || stored === 'list') {
        setModeState(stored)
      }
    } catch {
      /* localStorage indisponível */
    }
    setHydrated(true)
  }, [storageKey])

  const setMode = useCallback(
    (next: PersistedViewMode) => {
      setModeState(next)
      try {
        localStorage.setItem(storageKey, next)
      } catch {
        /* ignore */
      }
    },
    [storageKey],
  )

  return { mode, setMode, hydrated }
}
