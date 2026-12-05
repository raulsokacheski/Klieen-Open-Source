'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ChevronsUpDown, Users } from 'lucide-react'
import { useProfessionalFilter } from './ProfessionalFilterContext'

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function ProfessionalAvatar({
  professional,
}: {
  professional: { name: string; avatar_url: string | null } | null
}) {
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary-fixed/20">
      {professional?.avatar_url ? (
        <img
          src={professional.avatar_url}
          alt={professional.name}
          className="h-full w-full object-cover"
        />
      ) : professional ? (
        <span className="text-xs font-bold text-primary">{getInitials(professional.name)}</span>
      ) : (
        <Users className="h-4 w-4 text-primary" />
      )}
    </div>
  )
}

export function ProfessionalSwitcher({ isSecretariado = false }: { isSecretariado?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const {
    professionals,
    selectedProfId,
    setSelectedProfId,
    archiveMode,
    lockedProfId,
  } = useProfessionalFilter()

  const selectedProfessional = useMemo(
    () => professionals.find((professional) => professional.id === selectedProfId) ?? null,
    [professionals, selectedProfId],
  )

  const isReadOnly =
    archiveMode || (Boolean(lockedProfId) && professionals.length === 1)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (professionals.length === 0) return null

  if (isReadOnly && selectedProfessional) {
    return (
      <div className="flex w-full items-center gap-2 rounded-xl bg-outline-variant/10 px-3 py-2">
        <ProfessionalAvatar professional={selectedProfessional} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-on-surface">{selectedProfessional.name}</p>
          <p className="text-[10px] font-medium text-on-surface-variant">
            {archiveMode
              ? 'Histórico arquivado · somente leitura'
              : (selectedProfessional.profession ?? 'Profissional')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-container-highest/50"
      >
        <ProfessionalAvatar professional={selectedProfessional} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-on-surface">
            {selectedProfessional ? selectedProfessional.name : (professionals[0]?.name ?? '')}
          </p>
          <p className="text-[10px] font-medium text-on-surface-variant">
            {selectedProfessional
              ? (selectedProfessional.profession ?? 'Profissional')
              : `${professionals.length} profissiona${professionals.length === 1 ? 'l' : 'is'}`}
          </p>
        </div>

        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-outline" />
      </button>

      {open && (
        <div className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-xl bg-surface-container-lowest shadow-ambient dark:bg-surface-container-lowest">
          <p className="px-3 py-2 text-[10px] font-extrabold tracking-wider text-outline uppercase">
            {isSecretariado ? 'Secretariando para' : 'Profissional'}
          </p>

          {professionals.map((professional) => {
            const active = selectedProfId === professional.id

            return (
              <button
                key={professional.id}
                type="button"
                onClick={() => {
                  setSelectedProfId(professional.id)
                  setOpen(false)
                  router.refresh()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-surface-container-high"
              >
                <ProfessionalAvatar professional={professional} />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-on-surface">{professional.name}</p>
                </div>

                {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
