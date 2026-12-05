import Link from 'next/link'
import { ArrowRight, Lock } from 'lucide-react'
import { buildPlanUpgradeHref } from '@/lib/plans/plan-marketing'

type Props = {
  title: string
  description?: string
  motivo?: string
}

export function PlanUpgradeNotice({
  title,
  description = 'Este módulo não está incluído no seu plano atual.',
  motivo,
}: Props) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-8 text-center shadow-ambient">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300">
        <Lock className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-bold text-on-surface">{title}</h2>
      <p className="mt-2 text-sm text-on-surface-variant">{description}</p>
      <Link
        href={buildPlanUpgradeHref(motivo)}
        className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:opacity-95"
      >
        Ver planos
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
