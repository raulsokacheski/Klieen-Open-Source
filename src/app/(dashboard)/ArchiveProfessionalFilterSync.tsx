'use client'

import { useEffect } from 'react'
import { useProfessionalFilter } from './ProfessionalFilterContext'

type Props = {
  professionalId: string
  name: string
  avatarUrl: string | null
  profession?: string | null
}

export function ArchiveProfessionalFilterSync({
  professionalId,
  name,
  avatarUrl,
  profession = null,
}: Props) {
  const { applyArchiveScope, clearArchiveScope } = useProfessionalFilter()

  useEffect(() => {
    applyArchiveScope({
      professional: {
        id: professionalId,
        name,
        avatar_url: avatarUrl,
        profession,
        practice_areas: [],
        specialty: null,
      },
      patientsPath: `/p/dashboard/patients/archive/${professionalId}`,
    })
    return () => clearArchiveScope()
  }, [professionalId, name, avatarUrl, profession, applyArchiveScope, clearArchiveScope])

  return null
}
