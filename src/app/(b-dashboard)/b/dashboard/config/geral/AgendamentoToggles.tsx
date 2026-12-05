'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2, CalendarX2, Clock } from 'lucide-react'
import { setBlockMultipleActiveBookings } from '@/lib/actions/business'
import { LateToleranceInput } from './LateToleranceInput'

function ToggleSwitch({
  enabled,
  onChange,
  isPending,
  label,
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex h-7 w-14 items-center rounded-full transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        isPending ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer',
        enabled ? 'bg-primary' : 'bg-surface-container-highest',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
          enabled ? 'translate-x-8' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  )
}

export function AgendamentoToggles({
  initialBlockMultipleBookings,
  initialLateTolerance,
}: {
  initialBlockMultipleBookings: boolean
  initialLateTolerance: number
}) {
  const [blockMultiple, setBlockMultipleState] = useState(initialBlockMultipleBookings)
  const [pendingBlockMultiple, startBlockMultiple] = useTransition()
  const [savedBlockMultiple, setSavedBlockMultiple] = useState(false)

  const toggleBlockMultiple = () => {
    const next = !blockMultiple
    setBlockMultipleState(next)
    setSavedBlockMultiple(false)
    startBlockMultiple(async () => {
      const res = await setBlockMultipleActiveBookings(next)
      if (res.error) { setBlockMultipleState(!next) }
      else { setSavedBlockMultiple(true); setTimeout(() => setSavedBlockMultiple(false), 2000) }
    })
  }

  return (
    <div className="divide-y divide-outline-variant/20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-4 py-4 sm:px-6 hover:bg-surface-container-low/40 transition-colors group">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant group-hover:bg-surface-container-high transition-colors mt-0.5">
            <CalendarX2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface leading-tight">Bloquear agendamento duplicado</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Impede que um paciente envie um novo pedido enquanto já possui um agendamento{' '}
              <span className="font-medium">pendente ou confirmado com o mesmo profissional</span>.
              Convidados são identificados por telefone e nome; pacientes logados, pelo perfil (titular ou dependente).
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 shrink-0 w-full sm:w-auto">
          {pendingBlockMultiple ? (
            <span className="inline-block w-3.5 h-3.5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          ) : savedBlockMultiple ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
          ) : (
            <span className={`text-[10px] font-bold transition-colors ${blockMultiple ? 'text-primary' : 'text-outline'}`}>
              {blockMultiple ? 'Ativo' : 'Inativo'}
            </span>
          )}
          <ToggleSwitch
            enabled={blockMultiple}
            onChange={toggleBlockMultiple}
            isPending={pendingBlockMultiple}
            label={blockMultiple ? 'Desativar bloqueio de agendamento duplicado' : 'Ativar bloqueio de agendamento duplicado'}
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-4 py-4 sm:px-6 hover:bg-surface-container-low/40 transition-colors group">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant group-hover:bg-surface-container-high transition-colors mt-0.5">
            <Clock className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface leading-tight">Tolerância de atraso</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Com o cron de atraso ativo, marca automaticamente como{' '}
              <span className="font-medium">Não Compareceu</span> após o horário da consulta + tolerância
              escolhida. <span className="font-medium">Nunca</span> desliga o automático — nesse caso marque
              só manualmente na agenda.
            </p>
          </div>
        </div>
        <LateToleranceInput initial={initialLateTolerance} />
      </div>
    </div>
  )
}
