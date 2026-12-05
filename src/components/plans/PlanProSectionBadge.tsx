import { Lock } from 'lucide-react'

/** Inline badge for Pro-only sections within a partially unlocked page. */
export function PlanProSectionBadge({ label = 'Pro' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
      <Lock className="h-3 w-3" aria-hidden />
      {label}
    </span>
  )
}
