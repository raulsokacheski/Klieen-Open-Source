import { getAdminBookings } from '@/lib/actions/admin'
import { CalendarDays, Building2, ExternalLink, Phone } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; q?: string; status?: string }>
}

/** Valores alinhados a `booking_requests.status` (somente leitura na grade). */
const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  contacted: 'Contatado',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done: 'Concluído',
  late: 'Não compareceu',
}

const statusStyle: Record<string, string> = {
  pending: 'bg-warning/10 text-warning',
  contacted: 'bg-tertiary-container/40 text-tertiary',
  scheduled: 'bg-primary/10 text-primary',
  cancelled: 'bg-outline/10 text-outline',
  done: 'bg-secondary-container/40 text-secondary',
  late: 'bg-error/10 text-error',
}

const LIST_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'pending', label: 'Pendente' },
  { value: 'contacted', label: 'Contatado' },
  { value: 'scheduled', label: 'Agendado' },
  { value: 'done', label: 'Concluído' },
  { value: 'late', label: 'Não compareceu' },
  { value: 'cancelled', label: 'Cancelado' },
]

const VALID_LIST_STATUS = new Set(LIST_STATUS_FILTERS.map((f) => f.value))

function telHref(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return digits ? `tel:${digits}` : undefined
}

function formatBookingDateTime(preferredDate: string | null, preferredTime: string | null) {
  const datePart = preferredDate
    ? new Date(preferredDate + 'T00:00:00').toLocaleDateString('pt-BR', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—'
  const timePart =
    preferredDate && preferredTime ? `@ ${preferredTime.slice(0, 5)}` : ''
  return { datePart, timePart }
}

function statusBadge(status: string) {
  return (
    <span
      className={`inline-flex text-xs px-2 py-0.5 rounded-full font-medium ${statusStyle[status] ?? 'bg-outline/10 text-outline'}`}
    >
      {BOOKING_STATUS_LABEL[status] ?? status}
    </span>
  )
}

type BusinessJoin = { name: string; slug?: string | null } | null

function businessRow(businesses: unknown) {
  const b = businesses as BusinessJoin
  if (!b?.name) return null
  return b
}

function paginationHref(pageNum: number, search: string, status: string) {
  const q = new URLSearchParams()
  q.set('page', String(pageNum))
  if (search.trim()) q.set('q', search.trim())
  if (status) q.set('status', status)
  const s = q.toString()
  return s ? `?${s}` : '?'
}

function listFilterHref(search: string, statusFilter: string) {
  const q = new URLSearchParams()
  q.set('page', '1')
  if (search.trim()) q.set('q', search.trim())
  if (statusFilter) q.set('status', statusFilter)
  const s = q.toString()
  return s ? `?${s}` : '?'
}

export default async function AdminBookingsPage({ searchParams }: Props) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const search = params.q ?? ''
  const rawStatus = params.status ?? ''
  const status = VALID_LIST_STATUS.has(rawStatus) ? rawStatus : ''

  const { bookings, total } = await getAdminBookings(page, {
    status: status || undefined,
    search: search || undefined,
  })
  const totalPages = Math.ceil(total / 20)

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-4 px-4 py-4 sm:space-y-6 sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <CalendarDays className="h-6 w-6 shrink-0 text-tertiary" />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold text-on-surface sm:text-xl">Reservas</h1>
          <p className="text-xs text-outline">{total.toLocaleString()} pedidos de agendamento no total</p>
        </div>
      </div>

      <div className="space-y-4">
        <form
          method="GET"
          className="flex flex-col gap-2 rounded-3xl border border-outline-variant/25 bg-surface-container-low/80 p-3 dark:bg-surface-container/80 sm:flex-row sm:flex-wrap sm:items-stretch sm:p-4"
        >
          <input type="hidden" name="page" value="1" />
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <input
            name="q"
            defaultValue={search}
            placeholder="Buscar por nome do paciente ou telefone…"
            className="min-h-10 w-full min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 dark:bg-surface-container-high sm:min-w-48"
          />
          <button
            type="submit"
            className="h-10 w-full shrink-0 cursor-pointer rounded-xl bg-primary px-4 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 sm:w-auto"
          >
            Buscar
          </button>
        </form>

        <section
          className="rounded-3xl border border-outline-variant/25 bg-surface-container-low/80 p-3 dark:bg-surface-container/80 sm:p-4"
          aria-label="Filtrar por situação"
        >
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-outline">Situação na lista</p>
          <div className="flex flex-wrap gap-2">
            {LIST_STATUS_FILTERS.map(({ value, label }) => {
              const active = status === value
              return (
                <a
                  key={value || 'all'}
                  href={listFilterHref(search, value)}
                  className={[
                    'inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors active:scale-[0.98]',
                    active
                      ? 'border-primary/50 bg-primary/15 text-primary shadow-sm ring-1 ring-primary/20'
                      : 'border-outline-variant/40 bg-surface text-on-surface-variant hover:border-outline-variant hover:bg-surface-container-highest/50 dark:bg-surface-container-high/60',
                  ].join(' ')}
                >
                  {label}
                </a>
              )
            })}
          </div>
        </section>
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container-low py-12 text-center text-sm text-outline dark:bg-surface-container">
          Nenhuma reserva encontrada.
        </div>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {bookings.map((b) => {
              const biz = businessRow(b.businesses)
              const { datePart, timePart } = formatBookingDateTime(b.preferred_date, b.preferred_time)
              const phoneHref = b.patient_phone ? telHref(b.patient_phone) : undefined
              return (
                <li
                  key={b.id}
                  className="rounded-3xl border border-outline-variant/20 bg-surface-container-low p-4 shadow-sm dark:bg-surface-container"
                >
                  <div className="flex flex-col gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium leading-tight text-on-surface">{b.patient_name}</p>
                      {b.patient_phone ? (
                        phoneHref ? (
                          <a
                            href={phoneHref}
                            className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant hover:text-primary"
                          >
                            <Phone className="h-3.5 w-3.5 shrink-0" />
                            {b.patient_phone}
                          </a>
                        ) : (
                          <p className="mt-1 text-xs text-outline">{b.patient_phone}</p>
                        )
                      ) : null}
                    </div>

                    <div className="border-t border-outline-variant/15 pt-3">
                      {biz ? (
                        <div className="flex flex-col gap-1">
                          <span className="flex min-w-0 items-center gap-1 text-xs text-on-surface-variant">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{biz.name}</span>
                          </span>
                          {biz.slug ? (
                            <a
                              href={`/${biz.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex w-fit max-w-full cursor-pointer items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <span className="truncate">/{biz.slug}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-outline">—</span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-outline-variant/15 pt-3 text-xs text-on-surface-variant">
                      <span className="whitespace-nowrap">
                        {datePart}
                        {timePart ? <span className="ml-1 text-outline">{timePart}</span> : null}
                      </span>
                    </div>

                    <div className="border-t border-outline-variant/15 pt-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Serviço</p>
                      <p className="mt-0.5 text-xs text-on-surface-variant">{b.service_name ?? '—'}</p>
                    </div>

                    {b.professional_name ? (
                      <div className="border-t border-outline-variant/15 pt-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Profissional</p>
                        <p className="mt-0.5 break-words text-xs text-on-surface-variant">{b.professional_name}</p>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant/15 pt-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-outline">Status</span>
                      {statusBadge(b.status)}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="hidden overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-low dark:bg-surface-container md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-outline-variant/30">
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Paciente
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Negócio
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Data / hora
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Serviço
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Profissional
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => {
                    const { datePart, timePart } = formatBookingDateTime(b.preferred_date, b.preferred_time)
                    const biz = businessRow(b.businesses)
                    return (
                      <tr
                        key={b.id}
                        className="border-b border-outline-variant/15 transition-colors hover:bg-surface-container-highest/30"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium leading-tight text-on-surface">{b.patient_name}</p>
                          <p className="text-xs text-outline">{b.patient_phone}</p>
                        </td>
                        <td className="px-4 py-3">
                          {biz ? (
                            <span className="flex items-center gap-1 text-xs text-on-surface-variant">
                              <Building2 className="h-3 w-3 shrink-0" />
                              {biz.name}
                            </span>
                          ) : (
                            <span className="text-xs text-outline">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                          {datePart}
                          {timePart ? <span className="ml-1 text-outline">{timePart}</span> : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-on-surface-variant">{b.service_name ?? '—'}</td>
                        <td className="max-w-[10rem] truncate px-4 py-3 text-xs text-on-surface-variant">
                          {b.professional_name ?? '—'}
                        </td>
                        <td className="px-4 py-3">{statusBadge(b.status)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {totalPages > 1 && (
        <nav
          className="flex flex-col gap-3 rounded-3xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 dark:bg-surface-container sm:flex-row sm:items-center sm:justify-between"
          aria-label="Paginação"
        >
          <p className="text-center text-xs text-outline sm:text-left">
            Página {page} de {totalPages}
          </p>
          <div className="flex gap-2 sm:justify-end">
            {page > 1 && (
              <a
                href={paginationHref(page - 1, search, status)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-lg bg-surface-container px-3 py-2 text-center text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 sm:flex-initial"
              >
                Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={paginationHref(page + 1, search, status)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-lg bg-primary/10 px-3 py-2 text-center text-xs font-medium text-primary transition-colors hover:bg-primary/20 sm:flex-initial"
              >
                Próxima
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  )
}
