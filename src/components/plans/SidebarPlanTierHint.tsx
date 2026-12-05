const tierHintBase =
  'shrink-0 rounded-full border border-outline-variant/35 font-bold uppercase text-outline'

/** Compact plan tier hint for sidebar nav items. */
export function SidebarPlanTierHint({
  label,
  inline = false,
}: {
  label: string
  /** Smaller badge for nested nav labels (ex.: Nova ficha). */
  inline?: boolean
}) {
  if (inline) {
    return (
      <span className={`${tierHintBase} bg-surface-container px-1 py-px text-[8px] tracking-wide`}>
        {label}
      </span>
    )
  }

  return (
    <span
      className={`sidebar-label ml-auto ${tierHintBase} bg-surface-container px-1.5 py-0.5 text-[9px] tracking-wide group-data-[compact=true]/sidebar-shell:hidden`}
    >
      {label}
    </span>
  )
}
