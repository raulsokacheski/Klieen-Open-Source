import { Clock, Compass } from 'lucide-react'
import { getPatientBookingsPartitioned } from '@/lib/patient-bookings'
import { PatientBookingCard } from '../_components/PatientBookingUi'

export default async function ClientHistoryPage() {
  const { history } = await getPatientBookingsPartitioned()

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Histórico</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface md:text-3xl">
          Consultas anteriores
        </h1>
        <p className="mt-2 max-w-xl text-sm text-on-surface-variant md:text-[15px]">
          Status, data e local dos atendimentos já realizados ou encerrados.
        </p>
      </div>

      {history.length === 0 ? (
        <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-8 shadow-ambient">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Clock className="h-6 w-6 text-primary" />
          </div>
          <p className="text-base font-bold text-on-surface">Nenhum registro no histórico</p>
          <p className="mt-1 max-w-md text-sm text-on-surface-variant">
            Consultas concluídas, canceladas ou datas passadas aparecem aqui.
          </p>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="mt-5 inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-outline-variant/60 px-4 py-2.5 text-sm font-semibold text-on-surface opacity-60"
          >
            <Compass className="h-4 w-4 text-primary" />
            Explorar clínicas
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {history.map((row) => (
            <li key={row.id}>
              <PatientBookingCard row={row} showStatus />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
