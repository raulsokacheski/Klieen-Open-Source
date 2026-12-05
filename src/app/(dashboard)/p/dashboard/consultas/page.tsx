import { redirect } from 'next/navigation'
import { BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS } from '@/lib/booking/booking-requests-date-range'
import { getBookingRequestsInDateRange, type BookingRequest } from '@/lib/actions/booking-request'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  redirectIfNoPDashboardScope,
  redirectIfSecretariadoModuleDenied,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { ConsultasPeriodoPanel } from './ConsultasPeriodoPanel'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'

export const metadata = { title: 'Consultas do período — KLIEEN' }

function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, mo, d] = s.split('-').map(Number)
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

function resolveConsultasPeriod(fromRaw?: string, toRaw?: string): { from: string; to: string } {
  if (
    fromRaw &&
    toRaw &&
    isValidIsoDate(fromRaw) &&
    isValidIsoDate(toRaw) &&
    fromRaw <= toRaw
  ) {
    const fp = fromRaw.split('-').map(Number)
    const tp = toRaw.split('-').map(Number)
    const fromUtc = Date.UTC(fp[0], fp[1] - 1, fp[2])
    const toUtc = Date.UTC(tp[0], tp[1] - 1, tp[2])
    const spanDays = Math.floor((toUtc - fromUtc) / 86_400_000) + 1
    if (spanDays >= 1 && spanDays <= BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS) {
      return { from: fromRaw, to: toRaw }
    }
  }

  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const p2 = (n: number) => String(n).padStart(2, '0')
  return {
    from: `${start.getFullYear()}-${p2(start.getMonth() + 1)}-${p2(start.getDate())}`,
    to: `${end.getFullYear()}-${p2(end.getMonth() + 1)}-${p2(end.getDate())}`,
  }
}

const STATUSES_WITH_CANCELLED: BookingRequest['status'][] = [
  'pending',
  'contacted',
  'scheduled',
  'done',
  'late',
  'cancelled',
]

export default async function ConsultasPeriodoPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string
    to?: string
    cancelados?: string
    mostrar_concluidos?: string
  }>
}) {
  const sp = await searchParams

  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  redirectIfSecretariadoModuleDenied(operational!.scope, 'p_consultas')

  const { scope, dataScope } = operational!
  const { businessId } = scope

  const includeCancelled = sp.cancelados === '1'
  const bounds = resolveConsultasPeriod(sp.from, sp.to)

  const requests = await getBookingRequestsInDateRange({
    businessId,
    professionalId: dataScope.professionalId,
    professionalIds: dataScope.professionalIds,
    locationIds: dataScope.locationIds,
    dateFrom: bounds.from,
    dateTo: bounds.to,
    statuses: includeCancelled ? STATUSES_WITH_CANCELLED : null,
    listProfile: 'billing',
  })

  const mostrarConcluidos = sp.mostrar_concluidos === '1'

  return (
    <DashboardPageContainer className="min-w-0 gap-4 sm:gap-8">
      <ConsultasPeriodoPanel
        key={`${bounds.from}-${bounds.to}`}
        requests={requests}
        periodFrom={bounds.from}
        periodTo={bounds.to}
        includeCancelled={includeCancelled}
        mostrarConcluidos={mostrarConcluidos}
      />
    </DashboardPageContainer>
  )
}
