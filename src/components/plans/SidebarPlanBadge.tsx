import Link from 'next/link'
import { CreditCard, Star } from 'lucide-react'
import type { PlanSlug } from '@/lib/plans/types'

type Props = {
  planName: string
  planSlug: PlanSlug
}

function badgeClasses(slug: PlanSlug): string {
  if (slug === 'pro') return 'bg-primary/12 text-primary border-primary/20 hover:bg-primary/18'
  if (slug === 'apoiador') return 'bg-tertiary/12 text-tertiary border-tertiary/20 hover:bg-tertiary/18'
  if (slug === 'enterprise') return 'bg-secondary/12 text-secondary border-secondary/20 hover:bg-secondary/18'
  if (slug === 'gratis') return 'bg-surface-container-highest text-on-surface-variant border-outline-variant/25 hover:bg-surface-container-high'
  return 'bg-secondary/12 text-secondary border-secondary/20 hover:bg-secondary/18'
}

/** Chip compacto de plano — alinhado ao branding da sidebar. */
export function SidebarPlanBadge({ planName, planSlug }: Props) {
  return (
    <Link
      href="/planos"
      title={`Plano ${planName} — ver detalhes`}
      className={[
        'inline-flex min-w-0 max-w-[5.5rem] cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none transition-colors',
        'group-data-[compact=true]/sidebar-shell:max-w-none group-data-[compact=true]/sidebar-shell:px-2 group-data-[compact=true]/sidebar-shell:py-1',
        badgeClasses(planSlug),
      ].join(' ')}
    >
      <CreditCard className="h-3 w-3 shrink-0 opacity-70 group-data-[compact=true]/sidebar-shell:h-2.5 group-data-[compact=true]/sidebar-shell:w-2.5" aria-hidden />
      <span className="truncate group-data-[compact=true]/sidebar-shell:hidden">{planName}</span>
      <span className="hidden truncate group-data-[compact=true]/sidebar-shell:inline" aria-hidden>
        {planName.slice(0, 3)}
      </span>
      {planSlug === 'pro' ? (
        <Star className="h-3 w-3 shrink-0 fill-current group-data-[compact=true]/sidebar-shell:h-2.5 group-data-[compact=true]/sidebar-shell:w-2.5" />
      ) : null}
    </Link>
  )
}
