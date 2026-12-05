export function ReportsStatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string
  value: string | number
  sub?: string
  icon: React.ElementType
  accent: string
}) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-surface-container-lowest p-5 shadow-ambient">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${accent}`}>
        <Icon className="h-5 w-5 text-on-primary" />
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold tracking-tight text-on-surface">{value}</p>
        <p className="text-xs leading-tight text-on-surface-variant">{label}</p>
        {sub && <p className="mt-0.5 text-[10px] text-outline">{sub}</p>}
      </div>
    </div>
  )
}
