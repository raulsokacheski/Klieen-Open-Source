'use client'

import Link from 'next/link'
import { cyclePhaseLabel, scheduleCycleModeLabel } from '@/lib/scheduling/fortnight'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import {
  getProfessionalScheduleOverview,
  type ProfessionalScheduleOverviewBlock,
} from '@/lib/actions/professionals'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { Building2, CalendarDays, ExternalLink, Loader2 } from 'lucide-react'

const DAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

interface Props {
  initialBlocks: ProfessionalScheduleOverviewBlock[]
  initialLoadError: string | null
  /** Dono do negócio: mostra atalho para o fluxo de edição no painel /b. */
  canManageInBusinessPanel: boolean
}

export function MyScheduleReadOnlyClient({
  initialBlocks,
  initialLoadError,
  canManageInBusinessPanel,
}: Props) {
  const { selectedProfId, professionals } = useProfessionalFilter()
  const mountedRef = useRef(false)
  const [blocks, setBlocks] = useState<ProfessionalScheduleOverviewBlock[]>(initialBlocks)
  const [loadError, setLoadError] = useState<string | null>(initialLoadError)
  const [loading, startTransition] = useTransition()

  const loadOverview = useCallback((profId: string) => {
    startTransition(async () => {
      setLoadError(null)
      const res = await getProfessionalScheduleOverview(profId)
      if ('error' in res) {
        setLoadError(res.error)
        setBlocks([])
        return
      }
      setBlocks(res.blocks)
    })
  }, [])

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (!selectedProfId) {
      queueMicrotask(() => {
        setBlocks([])
        setLoadError(null)
      })
      return
    }
    loadOverview(selectedProfId)
  }, [selectedProfId, loadOverview])

  if (!professionals.find(p => p.id === selectedProfId)) {
    return (
      <div className="flex items-center justify-center bg-surface-container-lowest rounded-3xl shadow-ambient p-16">
        <div className="text-center max-w-sm">
          <h3 className="text-lg font-bold text-on-surface mb-1 tracking-tight">
            Nenhum profissional selecionado
          </h3>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Selecione um profissional no menu para ver os horários cadastrados.
          </p>
        </div>
      </div>
    )
  }

  const manageHref =
    selectedProfId != null ? `/b/dashboard/professionals/${selectedProfId}/manage` : '/b/dashboard/professionals'

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <p className="text-sm text-on-surface-variant max-w-2xl leading-relaxed">
          {canManageInBusinessPanel ? (
            <>
              Visão dos dias e horários em que este profissional está cadastrado, por unidade. Para
              alterar, use o{' '}
              <span className="font-semibold text-on-surface">Painel de Configurações</span> na etapa
              de horários do profissional.
            </>
          ) : (
            <>
              Estes são os horários cadastrados para você. Para alterações, fale com o responsável
              pelo negócio.
            </>
          )}
        </p>
        {canManageInBusinessPanel && selectedProfId && (
          <Link
            href={manageHref}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/8 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 transition-colors cursor-pointer"
          >
            Alterar no painel de configurações
            <ExternalLink className="w-4 h-4" aria-hidden />
          </Link>
        )}
      </div>

      <div className="relative min-h-[120px]">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-surface/60 backdrop-blur-sm">
            <Loader2 className="w-8 h-8 animate-spin text-primary" aria-hidden />
          </div>
        )}

        {loadError && (
          <div className="rounded-2xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error">
            {loadError}
          </div>
        )}

        {!loadError && blocks.length === 0 && !loading && (
          <div className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest px-6 py-12 text-center shadow-ambient">
            <CalendarDays className="w-10 h-10 mx-auto text-on-surface-variant mb-3" aria-hidden />
            <p className="text-sm font-semibold text-on-surface mb-1">Nenhum horário cadastrado</p>
            <p className="text-xs text-on-surface-variant max-w-md mx-auto leading-relaxed">
              Quando houver agenda por unidade, ela aparecerá aqui.
            </p>
          </div>
        )}

        {!loadError && blocks.length > 0 && (
          <div className="space-y-5">
            {blocks.map(block => (
              <section
                key={block.locationId ?? 'global'}
                className="rounded-3xl border border-outline-variant/25 bg-surface-container-lowest shadow-ambient overflow-hidden"
              >
                <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/20 bg-surface-container-low/80">
                  <Building2 className="w-5 h-5 text-primary shrink-0" aria-hidden />
                  <h2 className="text-base font-bold text-on-surface tracking-tight">
                    {block.locationLabel}
                  </h2>
                </div>
                <ul className="divide-y divide-outline-variant/15">
                  {block.workingDays.map(day => (
                    <li key={day.day_of_week} className="px-5 py-4">
                      <p className="text-sm font-bold text-on-surface mb-2">
                        {DAY_FULL[day.day_of_week] ?? `Dia ${day.day_of_week}`}
                        {day.schedule_cycle_weeks > 1 && day.fortnight_phase >= 0 && (
                          <span className="ml-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                            · {scheduleCycleModeLabel(day.schedule_cycle_weeks)} semana{' '}
                            {cyclePhaseLabel(day.fortnight_phase)}
                          </span>
                        )}
                      </p>
                      <ul className="space-y-2">
                        {day.segments.map((seg, idx) => (
                          <li
                            key={`${day.day_of_week}-${idx}`}
                            className="text-sm text-on-surface-variant pl-3 border-l-2 border-primary/40"
                          >
                            <span className="tabular-nums font-medium text-on-surface">
                              {seg.start_time} – {seg.end_time}
                            </span>
                            {seg.break_start && seg.break_end && (
                              <span className="block text-xs mt-1 text-on-surface-variant">
                                Intervalo: {seg.break_start} – {seg.break_end}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
