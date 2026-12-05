import {
  businessAccountStatusLabel,
  parseBusinessAccountStatus,
} from '@/lib/business/account-status'
import type { PlanSlug } from '@/lib/plans/types'

export function planBadgeClasses(slug: PlanSlug): string {
  if (slug === 'pro') return 'bg-primary/12 text-primary border-primary/20'
  if (slug === 'apoiador') return 'bg-tertiary/12 text-tertiary border-tertiary/20'
  if (slug === 'enterprise') return 'bg-secondary/12 text-secondary border-secondary/20'
  if (slug === 'gratis') return 'bg-surface-container-highest text-on-surface-variant border-outline-variant/25'
  return 'bg-secondary/12 text-secondary border-secondary/20'
}

function statusBadgeClasses(status: ReturnType<typeof parseBusinessAccountStatus>): string {
  if (status === 'suspended') {
    return 'bg-error-container/30 text-error border-error/20'
  }
  return 'bg-amber-500/15 text-amber-800 border-amber-500/25 dark:text-amber-200'
}

type Props = {
  planName?: string
  planSlug?: PlanSlug
  accountStatus?: unknown
}

export function AccountBusinessMetaBadges({ planName, planSlug, accountStatus }: Props) {
  const status = parseBusinessAccountStatus(accountStatus)
  const showStatus = status === 'pending_verification' || status === 'suspended'
  const showPlan = Boolean(planName && planSlug)

  if (!showPlan && !showStatus) return null

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {showPlan ? (
        <span
          className={[
            'inline-flex max-w-full items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none',
            planBadgeClasses(planSlug!),
          ].join(' ')}
        >
          <span className="truncate">{planName}</span>
        </span>
      ) : null}
      {showStatus ? (
        <span
          className={[
            'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none',
            statusBadgeClasses(status),
          ].join(' ')}
        >
          {businessAccountStatusLabel(status)}
        </span>
      ) : null}
    </div>
  )
}
