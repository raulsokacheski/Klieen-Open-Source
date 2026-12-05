'use client'

import { useMemo } from 'react'
import { CalendarDays, User } from 'lucide-react'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { ProfessionalCalendarViewSelect } from '@/components/dashboard/ProfessionalCalendarViewSelect'
import type { CalendarDefaultView } from '@/lib/actions/professionals'

export function ProfessionalDefaultCalendarViewPanel({
  initialDefaultCalendarViewByProfessionalId,
}: {
  initialDefaultCalendarViewByProfessionalId: Record<string, CalendarDefaultView>
}) {
  const { selectedProfId, professionals, mounted } = useProfessionalFilter()

  const selectedProf = useMemo(
    () => professionals.find((p) => p.id === selectedProfId) ?? null,
    [professionals, selectedProfId],
  )

  const currentView: CalendarDefaultView = selectedProfId
    ? (initialDefaultCalendarViewByProfessionalId[selectedProfId] ?? 'week')
    : 'week'

  const showProfChip = mounted && professionals.length > 1 && selectedProf

  if (professionals.length === 0) {
    return (
      <div className="px-6 py-4">
        <p className="text-sm text-on-surface-variant">
          Cadastre um profissional no negócio para configurar a visualização da agenda.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      {showProfChip && (
        <div className="px-6 pt-4 pb-1">
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-primary-fixed/20 border border-primary/20">
            <User className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-xs font-bold text-primary truncate max-w-[200px]">{selectedProf.name}</span>
          </div>
          <p className="text-[11px] text-on-surface-variant mt-2">
            Troque o profissional pelo seletor no topo do painel para ajustar outro perfil.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-6 py-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant">
            <CalendarDays className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface leading-tight">Visualização padrão da agenda</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Escolha se a agenda abre em modo <span className="font-medium">semanal</span> ou{' '}
              <span className="font-medium">mensal</span> ao entrar em Agenda
              {showProfChip ? ` para ${selectedProf.name}` : ''}.
            </p>
          </div>
        </div>
        {selectedProfId ? (
          <ProfessionalCalendarViewSelect
            key={selectedProfId}
            professionalId={selectedProfId}
            initial={currentView}
          />
        ) : (
          <select
            disabled
            className="min-h-11 w-full sm:w-auto min-w-[12rem] rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-sm font-medium text-on-surface opacity-60 cursor-not-allowed"
            aria-label="Visualização padrão da agenda"
          >
            <option>Semanal</option>
          </select>
        )}
      </div>
    </div>
  )
}
