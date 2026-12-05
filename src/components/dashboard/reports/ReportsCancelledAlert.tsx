import { XCircle } from 'lucide-react'

export function ReportsCancelledAlert({ cancelledCount }: { cancelledCount: number }) {
  if (cancelledCount <= 0) return null

  const isOne = cancelledCount === 1

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-outline-variant/40 px-4 py-3 sm:items-center">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant sm:mt-0" />
      <p className="text-xs leading-relaxed text-on-surface-variant">
        <span className="font-bold text-on-surface">{cancelledCount}</span>{' '}
        {isOne ? 'solicitação cancelada' : 'solicitações canceladas'} no mês. Vale conferir se há
        padrão por horário, profissional ou serviço.
      </p>
    </div>
  )
}
