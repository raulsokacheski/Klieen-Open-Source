const BRAZIL_TZ = 'America/Sao_Paulo'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Ex.: `2026-12-30` → `30 de dezembro (terça-feira)` */
export function formatBookingDatePt(isoDate: string): string {
  const trimmed = String(isoDate ?? '').trim()
  if (!trimmed || !ISO_DATE_RE.test(trimmed)) return trimmed

  const d = new Date(`${trimmed}T12:00:00`)
  if (Number.isNaN(d.getTime())) return trimmed

  const day = d.toLocaleDateString('pt-BR', { day: 'numeric', timeZone: BRAZIL_TZ })
  const month = d.toLocaleDateString('pt-BR', { month: 'long', timeZone: BRAZIL_TZ })
  const weekday = d.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: BRAZIL_TZ })

  return `${day} de ${month} (${weekday})`
}

const BOOKING_TEMPLATE_DATE_VARS = new Set([
  'preferred_date',
  'previous_preferred_date',
  'new_preferred_date',
  'due_date',
  'target_date',
])

export function formatBookingTemplateDateVars(vars: Record<string, string>): Record<string, string> {
  const out = { ...vars }
  for (const key of BOOKING_TEMPLATE_DATE_VARS) {
    const raw = out[key]
    if (raw?.trim()) {
      out[key] = formatBookingDatePt(raw)
    }
  }
  return out
}
