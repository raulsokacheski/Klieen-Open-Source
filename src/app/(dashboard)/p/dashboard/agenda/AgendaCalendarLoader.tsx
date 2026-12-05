'use client'

import dynamic from 'next/dynamic'

function AgendaCalendarSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-low/40"
      style={{ minHeight: 640 }}
      aria-busy="true"
      aria-label="Carregando agenda"
    >
      <div className="flex items-center justify-between gap-3 border-b border-outline-variant/25 px-4 py-3">
        <div className="h-8 w-28 animate-pulse rounded-lg bg-outline-variant/25" />
        <div className="h-8 w-40 animate-pulse rounded-lg bg-outline-variant/20" />
        <div className="h-8 w-24 animate-pulse rounded-lg bg-outline-variant/25" />
      </div>
      <div className="grid grid-cols-8 border-b border-outline-variant/20">
        <div className="h-10 border-r border-outline-variant/15 bg-surface-container-low/50" />
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            className="flex flex-col items-center justify-center gap-1 border-r border-outline-variant/15 last:border-r-0 px-1 py-2"
          >
            <div className="h-3 w-8 animate-pulse rounded bg-outline-variant/30" />
            <div className="h-4 w-6 animate-pulse rounded bg-outline-variant/20" />
          </div>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {Array.from({ length: 12 }, (_, row) => (
          <div key={row} className="grid grid-cols-8 border-b border-outline-variant/10" style={{ minHeight: 48 }}>
            <div className="border-r border-outline-variant/15 bg-surface-container-low/40 px-2 pt-2">
              <div className="ml-auto h-2.5 w-8 animate-pulse rounded bg-outline-variant/25" />
            </div>
            {Array.from({ length: 7 }, (_, col) => (
              <div
                key={col}
                className="border-r border-outline-variant/10 last:border-r-0 px-1.5 py-1"
              >
                {row % 3 === col % 4 ? (
                  <div className="mt-1 h-6 animate-pulse rounded-md bg-primary/10" />
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const AgendaCalendar = dynamic(
  () => import('../AgendaCalendar').then((mod) => ({ default: mod.AgendaCalendar })),
  {
    ssr: false,
    loading: () => <AgendaCalendarSkeleton />,
  },
)

export { AgendaCalendar }
