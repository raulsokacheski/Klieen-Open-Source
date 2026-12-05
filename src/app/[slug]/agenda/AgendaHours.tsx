import { Clock } from 'lucide-react'
import type { WorkingDay } from './lib'

interface Props {
  workingDays: WorkingDay[] | null
  todayDow: number
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const

export function AgendaHours({ workingDays, todayDow }: Props) {
  return (
    <section className="space-y-4">
      <h2 className="px-1 text-xl font-extrabold tracking-tight text-on-surface">Horários</h2>

      <div className="rounded-[24px] border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-ambient">
        {workingDays && workingDays.length > 0 ? (
          <ul className="space-y-1">
            {WEEKDAYS.map((label, dow) => {
              const day = workingDays.find((d) => d.day_of_week === dow)
              const isOpen = day?.is_open ?? false
              const isToday = dow === todayDow
              return (
                <li
                  key={dow}
                  className={[
                    'flex items-center justify-between rounded-xl px-3 py-2 text-sm',
                    isToday ? 'bg-secondary-container font-bold text-on-secondary-container' : '',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'flex items-center gap-2 font-medium',
                      isToday
                        ? 'text-on-secondary-container'
                        : isOpen
                          ? 'text-on-surface'
                          : 'text-outline',
                    ].join(' ')}
                  >
                    {label}
                    {isToday && <span className="text-[11px] font-bold opacity-80">(Hoje)</span>}
                  </span>
                  {isOpen ? (
                    <span className="tabular-nums">
                      {day!.open_time} – {day!.close_time}
                    </span>
                  ) : (
                    <span className={isToday ? '' : 'text-outline'}>Fechado</span>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm text-outline">
            <Clock className="h-4 w-4" />
            Entre em contato para mais informações.
          </p>
        )}
      </div>
    </section>
  )
}
