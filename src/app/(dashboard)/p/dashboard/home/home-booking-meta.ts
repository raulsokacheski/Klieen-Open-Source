import type { TodayBooking } from '@/lib/actions/booking-request'

export const STATUS_LABELS: Record<TodayBooking['status'], string> = {
  pending: 'Pendente',
  contacted: 'Contactado',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done: 'Concluído',
  late: 'Não Compareceu',
}

export const STATUS_COLORS: Record<TodayBooking['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  contacted: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  done: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  late: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300',
}

export const DOT_COLORS: Record<TodayBooking['status'], string> = {
  pending: 'bg-yellow-500',
  contacted: 'bg-orange-500',
  scheduled: 'bg-blue-500',
  cancelled: 'bg-red-500',
  done: 'bg-green-500',
  late: 'bg-rose-500',
}
