import type { LocalToday } from '@/lib/actions/local-today'
import { localBookingState } from '@/lib/booking/local-booking-state'

type Props = {
  businessName: string
  today: LocalToday
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export function LocalToday({ businessName, today }: Props) {
  return (
    <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
      <h2 className="font-extrabold tracking-tight">Hoje em {businessName}</h2>
      <p className="mt-2 text-sm text-[#40484f]">
        {formatDate(today.date)}
        {today.pendingCount > 0 ? ` · ${today.pendingCount} pedido(s) em aberto` : ''}
      </p>
      {today.openPatientName ? (
        <p className="mt-2 text-sm font-semibold text-[#005061]">Em atendimento: {today.openPatientName}</p>
      ) : null}
      {today.items.length === 0 ? (
        <p className="mt-3 text-sm text-[#40484f]">Nenhum horário para hoje.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {today.items.map((item) => {
            const state = localBookingState(item)
            return (
              <li key={item.id} className="text-sm">
                <span className="font-semibold">{item.preferred_time}</span>
                <span> · {item.patient_name}</span>
                {item.service_name ? <span className="text-[#707880]"> · {item.service_name}</span> : null}
                {state === 'pending' ? <span className="text-[#005061]"> · Pedido</span> : null}
                {state === 'paused' ? <span className="text-[#005061]"> · Pausado</span> : null}
                {state === 'open' ? <span className="text-[#005061]"> · Em atendimento</span> : null}
                {state === 'done' ? <span className="text-[#707880]"> · Encerrado</span> : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
