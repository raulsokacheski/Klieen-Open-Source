export const RETURN_REMINDER_INTERVALS = [1, 3, 6, 12] as const

export type ReturnReminderIntervalMonths = (typeof RETURN_REMINDER_INTERVALS)[number]

export const DEFAULT_RETURN_REMINDER_INTERVALS: ReturnReminderIntervalMonths[] = [1, 3, 6, 12]

export const RETURN_REMINDER_DUE_WEBHOOK_EVENT = 'return_reminder_due' as const

export type ReturnReminderSettings = {
  return_reminders_enabled: boolean
  return_reminder_whatsapp_enabled: boolean
  return_reminder_default_interval_months: ReturnReminderIntervalMonths
  return_reminder_intervals: ReturnReminderIntervalMonths[]
}

export type ConsultationRecallStatus =
  | 'scheduled'
  | 'due'
  | 'notified'
  | 'completed'
  | 'cancelled'

export function isReturnReminderIntervalMonths(value: number): value is ReturnReminderIntervalMonths {
  return (RETURN_REMINDER_INTERVALS as readonly number[]).includes(value)
}

export function parseReturnReminderIntervals(raw: unknown): ReturnReminderIntervalMonths[] {
  if (!Array.isArray(raw)) return [...DEFAULT_RETURN_REMINDER_INTERVALS]
  const parsed = raw
    .map((v) => Number(v))
    .filter((v) => isReturnReminderIntervalMonths(v))
  const unique = [...new Set(parsed)].sort((a, b) => a - b)
  return unique.length > 0 ? unique : [...DEFAULT_RETURN_REMINDER_INTERVALS]
}

export function periodLabelMonths(months: number): string {
  if (months === 1) return '1 mês'
  if (months === 12) return '1 ano'
  return `${months} meses`
}

/** Add calendar months in America/Sao_Paulo and return ISO date (YYYY-MM-DD). */
export function computeReturnDueDate(consultationAt: Date, intervalMonths: ReturnReminderIntervalMonths): string {
  const brt = new Date(
    consultationAt.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }),
  )
  const y = brt.getFullYear()
  const m = brt.getMonth()
  const d = brt.getDate()
  const target = new Date(y, m + intervalMonths, d)
  const yy = target.getFullYear()
  const mm = String(target.getMonth() + 1).padStart(2, '0')
  const dd = String(target.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

export function formatDueDatePt(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function recallStatusLabel(status: ConsultationRecallStatus): string {
  switch (status) {
    case 'scheduled':
      return 'Programado'
    case 'due':
      return 'Prazo atingido'
    case 'notified':
      return 'Notificado'
    case 'completed':
      return 'Concluído'
    case 'cancelled':
      return 'Cancelado'
    default:
      return status
  }
}

type BusinessReturnRow = {
  return_reminders_enabled?: boolean | null
  return_reminder_whatsapp_enabled?: boolean | null
  return_reminder_default_interval_months?: number | null
  return_reminder_intervals?: number[] | null
}

type ProfessionalReturnRow = {
  return_reminders_enabled?: boolean | null
  return_reminder_whatsapp_enabled?: boolean | null
  return_reminder_default_interval_months?: number | null
  return_reminder_intervals?: number[] | null
}

export function resolveEffectiveReturnReminderSettings(
  business: BusinessReturnRow,
  professional?: ProfessionalReturnRow | null,
): ReturnReminderSettings {
  const businessEnabled = business.return_reminders_enabled !== false
  const profEnabled = professional?.return_reminders_enabled !== false
  const enabled = businessEnabled && profEnabled

  const businessIntervals = parseReturnReminderIntervals(business.return_reminder_intervals)
  const profIntervalsRaw = professional?.return_reminder_intervals
  const intervals =
    profIntervalsRaw != null && Array.isArray(profIntervalsRaw) && profIntervalsRaw.length > 0
      ? parseReturnReminderIntervals(profIntervalsRaw)
      : businessIntervals

  const businessDefaultRaw = Number(business.return_reminder_default_interval_months ?? 6)
  const businessDefault = isReturnReminderIntervalMonths(businessDefaultRaw) ? businessDefaultRaw : 6

  const profDefaultRaw =
    professional?.return_reminder_default_interval_months != null
      ? Number(professional.return_reminder_default_interval_months)
      : null
  const profDefault =
    profDefaultRaw != null && isReturnReminderIntervalMonths(profDefaultRaw) ? profDefaultRaw : null

  let defaultInterval = profDefault ?? businessDefault
  if (!intervals.includes(defaultInterval)) {
    defaultInterval = intervals[intervals.length - 1] ?? 6
  }

  const businessWhatsapp = business.return_reminder_whatsapp_enabled !== false
  const profWhatsapp = professional?.return_reminder_whatsapp_enabled
  const whatsappEnabled =
    profWhatsapp != null ? profWhatsapp !== false : businessWhatsapp

  return {
    return_reminders_enabled: enabled,
    return_reminder_whatsapp_enabled: whatsappEnabled,
    return_reminder_default_interval_months: defaultInterval,
    return_reminder_intervals: intervals,
  }
}
