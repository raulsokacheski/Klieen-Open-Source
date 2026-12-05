import Link from 'next/link'
import { buildPlanUpgradeHref } from '@/lib/plans/plan-marketing'

type Props = {
  label: string
  used: number
  limit: number | null
}

function remainingLabel(remaining: number): string {
  if (remaining === 0) return 'Limite atingido'
  return remaining === 1 ? '1 disponível' : `${remaining} disponíveis`
}

export function PlanLimitUsageBar({ label, used, limit }: Props) {
  const remaining = limit === null ? null : Math.max(0, limit - used)
  const isAtLimit = limit !== null && used >= limit
  const percent = limit === null || limit === 0 ? 0 : Math.min(100, Math.round((used / limit) * 100))

  return (
    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest/80 p-4 dark:bg-surface-container-low/30">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/75">
          Limite do plano — {label}
        </p>
        <p className="text-xs font-bold tabular-nums text-on-surface">
          {limit === null ? (
            <>
              <span>{used}</span>
              <span className="text-on-surface-variant font-semibold"> cadastrado{used === 1 ? '' : 's'}</span>
              <span className="mx-1.5 text-on-surface-variant/50" aria-hidden>
                ·
              </span>
              <span className="text-primary">Ilimitado</span>
            </>
          ) : (
            <>
              <span>
                {used} de {limit}
              </span>
              <span className="mx-1.5 text-on-surface-variant/50" aria-hidden>
                ·
              </span>
              <span className={isAtLimit ? 'text-amber-700 dark:text-amber-300' : 'text-on-surface-variant'}>
                {remainingLabel(remaining ?? 0)}
              </span>
            </>
          )}
        </p>
      </div>

      {limit !== null ? (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container-high"
          role="progressbar"
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-label={`${used} de ${limit} ${label.toLowerCase()} no plano`}
        >
          <div
            className={`h-full rounded-full transition-[width] ${isAtLimit ? 'bg-amber-500' : 'bg-primary'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container-high"
          aria-hidden
        >
          <div className="h-full w-full rounded-full bg-primary/25" />
        </div>
      )}

      {isAtLimit ? (
        <p className="mt-2.5 text-[11px] leading-snug text-on-surface-variant">
          Para cadastrar mais {label.toLowerCase()},{' '}
          <Link href={buildPlanUpgradeHref('scale')} className="cursor-pointer font-semibold text-primary hover:underline">
            faça upgrade do plano
          </Link>
          .
        </p>
      ) : null}
    </div>
  )
}
