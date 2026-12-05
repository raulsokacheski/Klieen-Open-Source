'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import {
  resolveSelectedProfessionalId,
  SELECTED_PROFESSIONAL_STORAGE_KEY,
  syncSelectedProfessionalCookie,
} from '@/lib/dashboard/selected-professional-filter'

export type ArchiveScope = {
  professional: ProfessionalSummary
  patientsPath: string
}

type ProfessionalFilterCtx = {
  professionals: ProfessionalSummary[]
  selectedProfId: string | null
  setSelectedProfId: (id: string | null) => void
  mounted: boolean
  lockedProfId: string | null
  archiveMode: boolean
  archivePatientsPath: string | null
  applyArchiveScope: (scope: ArchiveScope) => void
  clearArchiveScope: () => void
}

const ProfessionalFilterContext = createContext<ProfessionalFilterCtx>({
  professionals: [],
  selectedProfId: null,
  setSelectedProfId: () => {},
  mounted: false,
  lockedProfId: null,
  archiveMode: false,
  archivePatientsPath: null,
  applyArchiveScope: () => {},
  clearArchiveScope: () => {},
})

export function useProfessionalFilter() {
  return useContext(ProfessionalFilterContext)
}

export function ProfessionalFilterProvider({
  children,
  professionals: baseProfessionals,
  lockedProfId = null,
  initialSelectedProfId = null,
}: {
  children: React.ReactNode
  professionals: ProfessionalSummary[]
  lockedProfId?: string | null
  /** Lido no servidor (cookie) para alinhar SSR e hidratação. */
  initialSelectedProfId?: string | null
}) {
  const [archiveScope, setArchiveScope] = useState<ArchiveScope | null>(null)
  const [selectedProfId, _setSelectedProfId] = useState<string | null>(() =>
    lockedProfId ?? resolveSelectedProfessionalId(baseProfessionals, initialSelectedProfId),
  )
  const [mounted, setMounted] = useState(false)

  const professionals = archiveScope ? [archiveScope.professional] : baseProfessionals
  const effectiveLockedProfId = archiveScope?.professional.id ?? lockedProfId
  const archiveMode = Boolean(archiveScope)
  const archivePatientsPath = archiveScope?.patientsPath ?? null

  const applyArchiveScope = useCallback((scope: ArchiveScope) => {
    setArchiveScope(scope)
    _setSelectedProfId(scope.professional.id)
  }, [])

  const clearArchiveScope = useCallback(() => {
    setArchiveScope(null)
  }, [])

  useEffect(() => {
    if (archiveScope) {
      _setSelectedProfId(archiveScope.professional.id)
      setMounted(true)
      return
    }

    if (effectiveLockedProfId) {
      _setSelectedProfId(effectiveLockedProfId)
    } else {
      const saved = localStorage.getItem(SELECTED_PROFESSIONAL_STORAGE_KEY)
      const resolved = resolveSelectedProfessionalId(baseProfessionals, saved ?? initialSelectedProfId)
      if (resolved) {
        _setSelectedProfId(resolved)
        localStorage.setItem(SELECTED_PROFESSIONAL_STORAGE_KEY, resolved)
        syncSelectedProfessionalCookie(resolved)
      } else {
        _setSelectedProfId(null)
        localStorage.removeItem(SELECTED_PROFESSIONAL_STORAGE_KEY)
        syncSelectedProfessionalCookie(null)
      }
    }
    setMounted(true)
  }, [baseProfessionals, effectiveLockedProfId, archiveScope, initialSelectedProfId])

  const setSelectedProfId = useCallback(
    (id: string | null) => {
      if (effectiveLockedProfId || archiveScope) return
      if (id) {
        localStorage.setItem(SELECTED_PROFESSIONAL_STORAGE_KEY, id)
        syncSelectedProfessionalCookie(id)
      } else {
        localStorage.removeItem(SELECTED_PROFESSIONAL_STORAGE_KEY)
        syncSelectedProfessionalCookie(null)
      }
      _setSelectedProfId(id)
    },
    [effectiveLockedProfId, archiveScope],
  )

  const value = useMemo(
    () => ({
      professionals,
      selectedProfId,
      setSelectedProfId,
      mounted,
      lockedProfId: effectiveLockedProfId,
      archiveMode,
      archivePatientsPath,
      applyArchiveScope,
      clearArchiveScope,
    }),
    [
      professionals,
      selectedProfId,
      setSelectedProfId,
      mounted,
      effectiveLockedProfId,
      archiveMode,
      archivePatientsPath,
      applyArchiveScope,
      clearArchiveScope,
    ],
  )

  return (
    <ProfessionalFilterContext.Provider value={value}>
      {children}
    </ProfessionalFilterContext.Provider>
  )
}
