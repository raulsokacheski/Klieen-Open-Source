import Link from 'next/link'
import type { PatientBookingRow } from '@/lib/patient-bookings'

export const PATIENT_STATUS_LABELS: Record<PatientBookingRow['status'], string> = {
  pending: 'Pendente',
  contacted: 'Contactado',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done: 'Concluído',
  late: 'Não compareceu',
}

const PATIENT_STATUS_BADGE: Record<PatientBookingRow['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  contacted: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  done: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  late: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300',
}

function formatTime(time: string | null): string {
  if (!time) return '—'
  return time.slice(0, 5)
}

function formatDatePt(isoDate: string | null): string {
  if (!isoDate) return 'Data a definir'
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatPatientBookingSchedule(row: PatientBookingRow): string {
  const datePart = formatDatePt(row.preferred_date)
  const timePart = formatTime(row.preferred_time)
  if (!row.preferred_date) return datePart
  return `${datePart} · ${timePart}`
}

export function PatientBookingWhereLine({ row }: { row: PatientBookingRow }) {
  const name = row.business?.name ?? 'Estabelecimento'
  const slug = row.business?.slug
  const city = row.business?.city
  const state = row.business?.state
  const cityState = city && state ? `${city}/${state}` : city ?? state ?? null

  return (
    <div className="text-sm text-on-surface-variant">
      {slug ? (
        <Link href={`/${slug}`} className="font-semibold text-primary hover:underline">
          {name}
        </Link>
      ) : (
        <span className="font-semibold text-on-surface">{name}</span>
      )}
      {cityState ? <span className="mt-0.5 block text-xs">{cityState}</span> : null}
      {row.location_name ? (
        <span className="mt-0.5 block text-xs">Unidade: {row.location_name}</span>
      ) : null}
      {row.professional_name ? (
        <span className="mt-0.5 block text-xs">{row.professional_name}</span>
      ) : null}
    </div>
  )
}

export function PatientStatusBadge({ status }: { status: PatientBookingRow['status'] }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${PATIENT_STATUS_BADGE[status]}`}
    >
      {PATIENT_STATUS_LABELS[status]}
    </span>
  )
}

export function PatientBookingCard({
  row,
  showStatus = false,
}: {
  row: PatientBookingRow
  showStatus?: boolean
}) {
  return (
    <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {row.service_name ? (
            <p className="font-semibold text-on-surface">{row.service_name}</p>
          ) : (
            <p className="font-semibold text-on-surface">Consulta</p>
          )}
          <p className="mt-1 text-sm text-on-surface-variant">{formatPatientBookingSchedule(row)}</p>
        </div>
        {showStatus ? <PatientStatusBadge status={row.status} /> : null}
      </div>
      <div className="mt-3">
        <PatientBookingWhereLine row={row} />
      </div>
      {(row.status === 'done' || row.status === 'late') && (row.session_started_at || row.session_ended_at) ? (
        <p className="mt-2 text-xs text-on-surface-variant">
          Atendimento:{' '}
          {row.session_started_at
            ? new Date(row.session_started_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
            : '—'}
          {row.session_ended_at
            ? ` — ${new Date(row.session_ended_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
            : ''}
        </p>
      ) : null}
    </div>
  )
}
