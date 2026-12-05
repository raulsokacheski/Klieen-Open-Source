import type { BookingRequest } from '@/lib/actions/booking-request'

export const STATUS_META: Record<
  BookingRequest['status'],
  { label: string; dotClass: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendente',
    dotClass: 'bg-error',
    badgeClass: 'bg-error-container/30 text-error',
  },
  contacted: {
    label: 'Contatado',
    dotClass: 'bg-tertiary',
    badgeClass: 'bg-tertiary-container/40 text-tertiary',
  },
  scheduled: {
    label: 'Agendado',
    dotClass: 'bg-primary',
    badgeClass: 'bg-primary-fixed/25 text-primary',
  },
  done: {
    label: 'Concluído',
    dotClass: 'bg-secondary',
    badgeClass: 'bg-secondary-container/40 text-secondary',
  },
  cancelled: {
    label: 'Cancelado',
    dotClass: 'bg-outline',
    badgeClass: 'bg-surface-container-high text-outline',
  },
  late: {
    label: 'Não compareceu',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300',
  },
}

export function formatReportDate(d: string | null): string {
  if (!d) return '—'
  const [, m, day] = d.split('-')
  return `${day}/${m}`
}

export function formatReportPhone(p: string): string {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

export function patientInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
