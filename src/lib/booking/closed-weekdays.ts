/** 0=Dom … 6=Sáb */
export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const

export type ClosedWeekdaysScheduleRow = {
  professional_id: string
  day_of_week: number
  fortnight_phase?: number | null
}

/**
 * Sem nenhum dia de trabalho → todos os dias fechados.
 * Trabalha os 7 dias → lista vazia (nenhum weekday fechado).
 */
export function closedWeekdaysFromWorkingDays(workingDays: Iterable<number>): number[] {
  const working = new Set(workingDays)
  if (working.size === 0) return [...ALL_WEEKDAYS]
  return ALL_WEEKDAYS.filter((d) => !working.has(d))
}

/**
 * Mapa professionalId → weekdays fechados, a partir das linhas de `professional_schedules`.
 *
 * Sem linhas: todos os dias fechados (conta nova / horário não habilitado).
 * Com linhas nos 7 dias: `[]` (nenhum weekday fechado — distinto do caso vazio).
 */
export function buildClosedWeekdaysMap(
  professionalIds: string[],
  rows: ClosedWeekdaysScheduleRow[] | null,
): Record<string, number[]> {
  const working: Record<string, Set<number>> = {}
  for (const row of rows ?? []) {
    if (!working[row.professional_id]) working[row.professional_id] = new Set()
    working[row.professional_id]!.add(row.day_of_week)
  }

  const result: Record<string, number[]> = {}
  for (const profId of professionalIds) {
    result[profId] = closedWeekdaysFromWorkingDays(working[profId] ?? [])
  }
  return result
}

/** Combina fechamento do negócio com o do profissional selecionado. */
export function resolveProfessionalClosedWeekdays(input: {
  professionalId?: string | null
  businessClosedWeekdays: number[]
  professionalClosedWeekdays: Record<string, number[]>
  locationProfessionalClosedWeekdays?: Record<string, Record<string, number[]>>
  locationId?: string | null
}): number[] {
  const {
    professionalId,
    businessClosedWeekdays,
    professionalClosedWeekdays,
    locationProfessionalClosedWeekdays,
    locationId,
  } = input

  if (!professionalId) return businessClosedWeekdays

  const locProfMap = locationId ? locationProfessionalClosedWeekdays?.[locationId] : undefined
  const profClosed = (locProfMap ?? professionalClosedWeekdays)[professionalId]

  if (profClosed == null) return [...ALL_WEEKDAYS]
  if (profClosed.length === 0) return businessClosedWeekdays

  return [...new Set([...businessClosedWeekdays, ...profClosed])].sort((a, b) => a - b)
}
