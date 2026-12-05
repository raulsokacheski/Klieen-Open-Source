type Props = {
  firstName: string
  upcomingCount: number
  businessesCount: number
}

export function ClientHomeHero({
  firstName,
  upcomingCount,
  businessesCount,
}: Props) {
  return (
    <header className="relative overflow-hidden rounded-2xl border border-outline-variant/55 bg-surface-container-lowest shadow-ambient dark:border-outline-variant/45">
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-primary via-primary/70 to-secondary/80"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-12 top-0 h-32 w-32 rounded-full bg-primary/8 blur-2xl dark:bg-primary/14"
        aria-hidden
      />

      <div className="relative grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-on-surface-variant sm:text-sm">Bem-vindo de volta</p>
          <h1 className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-on-surface sm:text-[1.75rem]">
            Olá,{' '}
            <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent dark:from-primary dark:to-secondary">
              {firstName}
            </span>
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
            Suas consultas, histórico e negócios em um só lugar.
          </p>
        </div>

        <div
          className="flex gap-2 sm:flex-col sm:gap-2.5 sm:border-l sm:border-outline-variant/40 sm:pl-5"
          aria-label="Resumo da conta"
        >
          <StatChip label="Próximas" value={upcomingCount} />
          <StatChip label="Negócios" value={businessesCount} />
        </div>
      </div>
    </header>
  )
}

function StatChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2.5 dark:border-outline-variant/40 sm:flex-col sm:items-stretch sm:justify-start sm:gap-0 sm:px-3 sm:py-2.5 sm:text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant sm:text-[11px]">
        {label}
      </p>
      <p className="text-xl font-extrabold tabular-nums leading-none text-on-surface sm:mt-1 sm:text-2xl">
        {value}
      </p>
    </div>
  )
}
