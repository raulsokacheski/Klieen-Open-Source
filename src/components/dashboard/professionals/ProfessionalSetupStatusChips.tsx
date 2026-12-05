import { CheckCircle2 } from 'lucide-react'
import {
  getProfessionalGestaoChecks,
  getProfessionalSetupSummary,
} from '@/lib/professional-cadastro-status'
import { isSecretariadoProfessionalType } from '@/lib/professional-type'
import type { ProfessionalCadastroStatusInput } from '@/lib/professional-cadastro-status'

function ProgressPill({
  label,
  done,
  total,
}: {
  label: string
  done: number
  total: number
}) {
  const complete = done >= total
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
        complete
          ? 'bg-primary/10 text-primary'
          : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
      }`}
    >
      {label} {done}/{total}
    </span>
  )
}

type Props = {
  professional: ProfessionalCadastroStatusInput
  scheduleOk: boolean
  servicesOk: boolean
  prontuarioOk: boolean
  className?: string
}

export function ProfessionalSetupStatusChips({
  professional,
  scheduleOk,
  servicesOk,
  prontuarioOk,
  className = '',
}: Props) {
  const isSecretariado = isSecretariadoProfessionalType(professional.professional_type)
  const gestao = isSecretariado
    ? []
    : getProfessionalGestaoChecks(scheduleOk, servicesOk, prontuarioOk)
  const summary = getProfessionalSetupSummary(professional, gestao)

  if (summary.allReady) {
    return (
      <p
        className={`mt-1.5 flex items-center gap-1 text-[11px] font-medium text-primary ${className}`.trim()}
        aria-label="Perfil e gestão completos"
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Perfil e gestão prontos
      </p>
    )
  }

  return (
    <div
      className={`mt-1.5 min-w-0 space-y-1 ${className}`.trim()}
      aria-label="Status do cadastro e da gestão"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <ProgressPill
          label="Cadastro"
          done={summary.cadastroDone}
          total={summary.cadastroTotal}
        />
        {summary.gestaoTotal > 0 ? (
          <ProgressPill label="Gestão" done={summary.gestaoDone} total={summary.gestaoTotal} />
        ) : null}
      </div>
      {summary.pendingLabels.length > 0 ? (
        <p className="text-[11px] leading-snug text-on-surface-variant line-clamp-2">
          <span className="font-semibold text-amber-800 dark:text-amber-300">Pendente: </span>
          {summary.pendingLabels.join(' · ')}
        </p>
      ) : null}
    </div>
  )
}
