import Link from 'next/link'
import { Lock } from 'lucide-react'
import { buildPlanUpgradeHref } from '@/lib/plans/plan-marketing'

type Props = {
  title?: string
  description?: string
  motivo?: string
}

export function PlanReadOnlyBanner({
  title = 'Modo somente leitura',
  description = 'Seu plano atual não permite editar este módulo. Seus registros anteriores permanecem disponíveis para consulta.',
  motivo,
}: Props) {
  return (
    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 px-4 py-3 sm:px-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <Lock className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold text-on-surface">{title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">{description}</p>
          </div>
        </div>
        <Link
          href={buildPlanUpgradeHref(motivo)}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary hover:opacity-95"
        >
          Ver planos
        </Link>
      </div>
    </div>
  )
}
